# Sonartienda

Taller de Base de Datos BDY1103, sección 001D. Caso académico de una tienda de música y coleccionables de Providencia. Los productos, fechas e importes son ficticios.

Oracle registra la venta, fija el precio del momento y actualiza las existencias. SQL*Plus exporta el catálogo y los comprobantes a [sonar.json](mongodb/sonar.json). MongoDB carga esa copia y calcula los importes por folio. La transferencia es manual y unidireccional. El ejemplo está acotado al conjunto de prueba.

## Resultados comprobados

| Control | Resultado | Registro |
|---|---|---|
| Oracle Database XE 21.3 con SQL*Plus | 32 controles, incluida la reversión de un lote de 1.000 ventas | [oracle.log](evidencias/oracle.log) |
| Dos sesiones Oracle en un esquema independiente | Una venta aceptada, la segunda con ORA-20003 y saldo cero | [concurrencia.log](evidencias/concurrencia.log) |
| MongoDB 8.0.40 con mongosh 2.14.3 | 15 controles en dos ejecuciones sucesivas con idéntica salida | [mongodb.log](evidencias/mongodb.log) |

Oracle 19c queda pendiente de ejecución. Los scripts utilizan sintaxis orientada a 19c. La versión de prueba fue XE 21c.

## 1. Preparación

Usa SQL*Plus y mongosh. Para obtener la carpeta desde GitHub, ejecuta lo siguiente en una terminal.

```sh
git clone https://github.com/vicentevergara1/Sonartienda.git
cd Sonartienda
```

Si descargaste el ZIP de entrega, abre la terminal en la carpeta `Codigo` que contiene este README. Ejecuta todos los comandos desde ese directorio. Conserva una copia de los registros si deseas contrastarlos con los nuevos. El instalador escribe `evidencias/oracle.log` y `mongodb/sonar.json`.

Necesitas **un esquema de prueba nuevo** en una PDB, con cuota en su tablespace y permisos CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE PROCEDURE y CREATE TRIGGER. Si ya tienes el esquema, omite el siguiente ejemplo. Solo un administrador de la PDB puede aprovisionarlo. En SQL*Plus, con una cuenta administradora conectada a esa PDB y un tablespace USERS disponible, usa una clave local alfanumérica que cumpla la política de tu instancia.

```sql
SET VERIFY OFF
ACCEPT clave CHAR PROMPT 'Clave del nuevo usuario SONAR: ' HIDE
CREATE USER sonar IDENTIFIED BY "&clave" QUOTA 30M ON users;
UNDEFINE clave
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE PROCEDURE, CREATE TRIGGER TO sonar;
```

## 2. Ejecución de Oracle

En una terminal, inicia SQL*Plus con tu usuario. Cambia el servicio XEPDB1 por el de tu instalación si corresponde, por ejemplo ORCLPDB1. SQL*Plus solicita la contraseña.

```sh
sqlplus -L sonar@//localhost:1521/XEPDB1
```

En el indicador SQL, ejecuta el instalador una sola vez.

```sql
@oracle/instalar.sql
```

Espera `ORACLE OK 32 controles` y el aviso de exportación. Los archivos numerados se ejecutan en orden. La instalación crea las tablas y confirma el conjunto inicial de dos ventas. El DDL de Oracle confirma cambios implícitamente. Ante una instalación parcial, revisa el primer error y usa un esquema nuevo. El error -20010 protege los objetos existentes.

Para repetir la demostración sobre los datos originales en una sesión de prueba sin trabajo pendiente, usa lo siguiente en SQL*Plus.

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

El inicio es inclusivo y el fin exclusivo. El stock y el mínimo son actuales. Las pruebas revierten sus cambios. Los procedimientos de reporte imprimen por DBMS_OUTPUT. Las funciones devuelven números. El siguiente bloque ilustra una llamada de caja reversible. Ejecútalo en una sesión de prueba independiente.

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

El primer saldo esperado es 1 y el segundo es 2. En una aplicación, concede EXECUTE sobre la interfaz necesaria y evita permisos directos de escritura en las tablas. El cliente decide si confirma o revierte la transacción.

## 3. Ejecución de MongoDB

Con MongoDB iniciado, usa la terminal del mismo directorio. Ajusta la conexión si tu servidor usa otro puerto o autenticación. La cuenta necesita permiso para crear colecciones e índices y ejecutar CRUD en `sonartienda_eft`.

```sh
mongosh --norc --quiet "mongodb://127.0.0.1:27017" --file mongodb/sonar.js
```

El resultado esperado es `MONGODB OK 15 controles`. El JSON incluido permite repetir esta parte sin tener Oracle instalado. Para demostrar la integración completa, ejecuta primero la exportación. El script usa el módulo fs de mongosh, por lo que necesita ejecutarse desde la raíz del código.

El script crea las colecciones si faltan, carga las vacías y compara los documentos con el archivo. Si hay diferencias de esquema o contenido, se detiene. Mantén esta base reservada para el ejemplo. El CRUD modifica y retira únicamente el producto temporal PRUEBA-01 que crea esa ejecución.

En mongosh se pueden inspeccionar los datos con estas consultas.

```js
use sonartienda_eft
db.ventas.findOne({ _id: 1001 })
db.productos.find({ $expr: { $lte: ["$stock", "$minimo"] } }).sort({ _id: 1 })
```

| Dato | Salida esperada con la muestra |
|---|---|
| Folios 1001 y 1002 | $62.000 y $33.000 CLP |
| Junio de 2026 | 6 unidades por $95.000 CLP |
| Reposición | COL-01 con 1 de mínimo 2 y VIN-01 con 2 de mínimo 3 |
| Catálogo final | 4 productos y 2 comprobantes |

## 4. Prueba opcional con dos cajas

Usa **otro esquema desechable** recién instalado con los mismos datos. Esta prueba confirma una venta y cambia su saldo. Abre dos conexiones SQL*Plus al mismo usuario en ese esquema.

En A, registra las últimas dos copias y deja pendiente la confirmación.

```sql
EXEC pkg_ventas.registrar(9001, DATE '2026-06-20', pkg_ventas.t_carrito(pkg_ventas.linea('VIN-01', 2)));
```

En B, solicita otra copia. La llamada espera el bloqueo de A.

```sql
EXEC pkg_ventas.registrar(9002, DATE '2026-06-20', pkg_ventas.t_carrito(pkg_ventas.linea('VIN-01', 1)));
```

En A ejecuta `COMMIT;`. En B debe aparecer ORA-20003. Comprueba el saldo 0 y el único folio 9001 en B.

```sql
SELECT stock FROM productos WHERE sku = 'VIN-01';
SELECT folio FROM ventas WHERE folio IN (9001, 9002);
```

## Alcance de la demostración

Cada venta admite hasta 20 líneas, un SKU distinto por línea y cantidades enteras de 1 a 9.999. El detalle queda cerrado ante cambios o eliminaciones. Los movimientos de devolución quedan fuera del caso. Las fechas son locales sin zona horaria. La exportación de SQL*Plus está pensada para la muestra, en una sola línea de hasta 32.767 caracteres. Un volumen mayor requiere paginar la extracción y adaptar los controles que fijan los valores de referencia.
