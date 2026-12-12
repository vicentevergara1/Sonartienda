# Sonartienda

**[Abrir la tienda en GitHub Pages](https://vicentevergara1.github.io/Sonartienda/web/)**

**Duoc UC · Ingeniería en Informática · Taller de Base de Datos (BDY1103) · Sección 001D**

En las evaluaciones del ramo trabajé con Sonartienda, una tienda de música de Providencia. Para el examen transversal quise probar qué pasaría si dos cajas intentaran vender las últimas copias del mismo vinilo al mismo tiempo.

Armé la parte de ventas en Oracle con PL/SQL y usé MongoDB para consultar cada comprobante con sus productos. También hice una página para mostrar en la presentación qué pasa con el stock cuando alguien compra un disco.

## Cómo probar la tienda

Para verla sin conexión, descarga y descomprime el proyecto. Abre **[web/index.html](web/index.html)** con doble clic en Chrome o Edge. En el ZIP de la entrega está en `Codigo/web/index.html`. Las imágenes y las fuentes vienen incluidas, así que puedes hacer la demostración sin internet.

Este es el ejemplo que preparé para explicar cuándo hay que reponer un producto.

1. Entra a **Ventas y stock** junto al carrito o en el pie de página. Si ya hiciste compras, presiona **Restablecer datos**, confirma y vuelve a abrir el panel. Al inicio hay 2 ventas por $95.000, 6 unidades vendidas y 2 productos por reponer.
2. Abre **Selección especial** y elige **Latitud**. Hay 6 copias a $30.000 cada una.
3. Cambia la cantidad a **4**, presiona **Añadir al carrito** y después **Finalizar compra**.
4. En el comprobante **1003**, abre **Ver documento JSON**. Verás el folio (`_id`), la fecha, el código `VIN-02`, la cantidad y el precio unitario. La página calcula `total` con los precios de esa compra y muestra $120.000 sin modificar la exportación original.
5. Selecciona **Ver ventas y stock**. Quedan 2 copias de Latitud, justo el mínimo. Por eso ya aparece en **Por reponer**, aunque todavía queden discos para vender.

Con esa venta se llega a **$215.000**, 10 unidades vendidas y 3 productos por reponer. Para repetir el ejemplo, usa **Ventas y stock → Restablecer datos → Sí, restablecer**.

La página usa una copia de los cuatro productos y los dos comprobantes de [sonar.json](mongodb/sonar.json). Las compras nuevas quedan en el navegador. No se hacen cobros ni se escriben datos en Oracle o MongoDB.

## Cómo resolví la venta

En [02_ventas.sql](oracle/02_ventas.sql) dejé el registro de la venta en `pkg_ventas.registrar`. El trigger `tr_detalle_fila` usa `SELECT ... FOR UPDATE` para bloquear la fila del producto mientras la caja revisa el stock y descuenta las unidades. Si otra caja pide el mismo disco, espera a que termine la primera y revisa cuántas copias quedan.

Una de las pruebas que más me sirve para explicar esto es la del folio 3004 en [05_pruebas.sql](oracle/05_pruebas.sql). Intento vender un CD de *Mar Adentro* y tres vinilos de *Lado Sur*, pero solo quedan dos vinilos. El procedimiento vuelve al `SAVEPOINT` del inicio de la venta. Así recupero el CD que ya se había descontado y evito que quede un comprobante a medias.

Guardé el precio unitario en el detalle porque, si mañana cambia el precio de un vinilo, la venta de hoy tiene que seguir sumando lo mismo.

Para pasar los datos a MongoDB usé [06_exportar.sql](oracle/06_exportar.sql). SQL*Plus genera un JSON que después lee [sonar.js](mongodb/sonar.js). Cada venta queda en un solo documento con un arreglo `items`. La copia se hace manualmente desde Oracle hacia MongoDB.

## 1. Preparar el proyecto

Para ejecutar los scripts uso SQL*Plus y mongosh. Si tienes Git, puedes clonar el repositorio desde la terminal.

```sh
git clone https://github.com/vicentevergara1/Sonartienda.git
cd Sonartienda
```

Si ya tienes el ZIP de la entrega, abre una terminal en `Codigo`. Todos los comandos parten desde la carpeta que contiene este README. El instalador vuelve a generar `evidencias/oracle.log` y `mongodb/sonar.json`. Guarda una copia antes si quieres comparar los resultados.

<details>
<summary>Crear el usuario de prueba en Oracle</summary>

Usa un esquema nuevo en una PDB. Si ya lo tienes con los permisos y la cuota necesarios, puedes saltarte este paso. Para crear el usuario, entra a esa PDB con una cuenta administradora en SQL*Plus. Este ejemplo supone que existe el tablespace `USERS`. Elige una clave local que cumpla las reglas de tu instalación.

```sql
SET VERIFY OFF
ACCEPT clave CHAR PROMPT 'Clave del nuevo usuario SONAR: ' HIDE
CREATE USER sonar IDENTIFIED BY "&clave" QUOTA 30M ON users;
UNDEFINE clave
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE PROCEDURE, CREATE TRIGGER TO sonar;
```

</details>

## 2. Ejecutar Oracle

En la terminal, cambia `XEPDB1` por el servicio de tu PDB si es distinto. SQL*Plus te pedirá la contraseña.

```sh
sqlplus -L sonar@//localhost:1521/XEPDB1
```

Ejecuta el instalador una vez en SQL*Plus.

```sql
@oracle/instalar.sql
```

Al final deberías ver `ORACLE OK 32 controles` y el aviso de exportación. El instalador crea los objetos, carga los datos iniciales y confirma las dos ventas del ejemplo. Si detecta objetos del proyecto, se detiene con `ORA-20010`. Si la instalación quedó a medias, revisa el primer error y usa otro esquema nuevo, porque Oracle confirma los cambios de estructura automáticamente.

### Probar una venta y deshacerla

En una sesión de prueba sin cambios pendientes, ejecuta este bloque. El stock de **Lado Sur** baja de 2 a 1 y vuelve a 2 después del `ROLLBACK`. Dejé el `COMMIT` en manos de quien llama al procedimiento para poder hacer esta prueba.

```sql
BEGIN
  pkg_ventas.registrar(2001, DATE '2026-06-12',
    pkg_ventas.t_carrito(pkg_ventas.linea('VIN-01', 1)));
END;
/
SELECT stock FROM productos WHERE sku = 'VIN-01';
ROLLBACK;
SELECT stock FROM productos WHERE sku = 'VIN-01';
```

### Repetir las pruebas y consultar junio

Con los datos originales puedes volver a ejecutar los controles, revisar el cierre y exportar los resultados. Las pruebas deshacen sus cambios. Para consultar junio uso desde el 1 de junio inclusive hasta el 1 de julio sin incluirlo.

```sql
SET SERVEROUTPUT ON SIZE UNLIMITED
@oracle/05_pruebas.sql
CALL p_informe(DATE '2026-06-01', DATE '2026-07-01');
CALL p_cierre();
SELECT f_ingresos(DATE '2026-06-01', DATE '2026-07-01') AS clp, f_alertas() AS alertas FROM dual;
SELECT sku, stock, minimo FROM productos WHERE stock <= minimo ORDER BY sku;
@oracle/06_exportar.sql
EXIT
```

Los procedimientos imprimen el informe con `DBMS_OUTPUT`. Las funciones devuelven los ingresos del período y la cantidad de productos que necesitan reposición según el stock actual.

## 3. Consultar la copia en MongoDB

Dejé el JSON en el repositorio para que esta parte se pueda probar por separado. Para recorrer el proceso completo, ejecuta antes la exportación de Oracle.

Con MongoDB iniciado, corre este comando desde la misma carpeta del README. Ajusta la conexión si usas otro puerto o autenticación. La cuenta necesita permisos para crear colecciones e índices y para leer y modificar datos en `sonartienda_eft`.

```sh
mongosh --norc --quiet "mongodb://127.0.0.1:27017" --file mongodb/sonar.js
```

El resultado esperado es `MONGODB OK 15 controles`. Usa una base de prueba. El script carga las colecciones vacías y verifica que coincidan con el archivo. Si encuentra diferencias, se detiene. Para probar el CRUD crea, consulta, modifica y elimina un producto temporal llamado `PRUEBA-01`.

Para revisar el primer comprobante y ver qué productos hay que reponer, abre mongosh y ejecuta estas consultas.

```js
use sonartienda_eft
db.ventas.findOne({ _id: 1001 })
db.productos.find({ $expr: { $lte: ["$stock", "$minimo"] } }).sort({ _id: 1 })
```

| Datos de la muestra inicial | Resultado |
|---|---|
| Folio 1001 | $62.000 |
| Folio 1002 | $33.000 |
| Total de junio de 2026 | 6 unidades por $95.000 |
| Productos por reponer | Pin Estrella (1 de 2) y Lado Sur (2 de 3) |

## 4. Prueba opcional con dos cajas

Esta es la prueba de las últimas dos copias de Lado Sur. Hazla en **otro esquema de prueba** con la instalación inicial porque aquí sí se confirma la venta. Abre dos sesiones de SQL*Plus con el mismo usuario de ese esquema.

En la caja A registra las dos copias y deja la venta sin confirmar.

```sql
EXEC pkg_ventas.registrar(9001, DATE '2026-06-20', pkg_ventas.t_carrito(pkg_ventas.linea('VIN-01', 2)));
```

En la caja B intenta vender una copia más. La llamada queda esperando.

```sql
EXEC pkg_ventas.registrar(9002, DATE '2026-06-20', pkg_ventas.t_carrito(pkg_ventas.linea('VIN-01', 1)));
```

Vuelve a la caja A y ejecuta `COMMIT;`. La caja B debería mostrar `ORA-20003` por falta de stock. Con estas consultas en B se puede revisar que queden cero copias y que solo se haya registrado el folio 9001.

```sql
SELECT stock FROM productos WHERE sku = 'VIN-01';
SELECT folio FROM ventas WHERE folio IN (9001, 9002);
```

## Resultados de las pruebas

| Prueba | Resultado | Registro |
|---|---|---|
| Oracle Database XE 21.3 | 32 controles, incluida la reversión de 1.000 ventas | [oracle.log](evidencias/oracle.log) |
| Dos cajas en Oracle | Una venta aceptada, la otra rechazada por stock insuficiente | [concurrencia.log](evidencias/concurrencia.log) |
| MongoDB 8.0.40 con mongosh 2.14.3 | 15 controles con el mismo resultado en dos ejecuciones | [mongodb.log](evidencias/mongodb.log) |

La versión de Oracle que probé fue XE 21c. Queda pendiente verificar los scripts en 19c.

## Alcance y referencias

Acoté cada venta a 20 productos distintos, con cantidades enteras de 1 a 9.999 por producto. Los detalles de las ventas quedan cerrados y las devoluciones quedaron fuera del proyecto. Las fechas son locales. La exportación de SQL*Plus está pensada para la muestra y usa una línea de hasta 32.767 caracteres. Para trabajar con más datos habría que dividir la exportación y ajustar los controles.

Para el diseño, el logo, las portadas y los precios de referencia tomé como base la [sección de vinilos de Sonar Tienda](https://www.sonartienda.cl/categorias/vinilos/) y sus otras categorías. La vitrina reúne 92 productos de referencia. Los cuatro productos del examen son ficticios y todas las existencias son de prueba. Es una simulación académica independiente de la tienda. Las fuentes [Oswald](web/assets/OFL-oswald.txt) y [Quicksand](web/assets/OFL-quicksand.txt) incluyen sus licencias.
