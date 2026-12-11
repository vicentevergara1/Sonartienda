CREATE TABLE productos (
    sku       VARCHAR2(16) PRIMARY KEY,
    nombre    VARCHAR2(80) NOT NULL,
    categoria VARCHAR2(30) NOT NULL,
    precio    NUMBER(9) NOT NULL CHECK (precio > 0),
    stock     NUMBER(8) NOT NULL CHECK (stock >= 0),
    minimo    NUMBER(8) NOT NULL CHECK (minimo >= 0)
);

CREATE TABLE ventas (
    folio NUMBER(9) PRIMARY KEY CHECK (folio > 0),
    fecha DATE NOT NULL
);

CREATE TABLE detalle_venta (
    folio           NUMBER(9) REFERENCES ventas(folio),
    sku             VARCHAR2(16) REFERENCES productos(sku),
    cantidad        NUMBER NOT NULL CHECK (cantidad BETWEEN 1 AND 9999 AND cantidad = TRUNC(cantidad)),
    precio_unitario NUMBER(9) NOT NULL CHECK (precio_unitario > 0),
    CONSTRAINT pk_detalle PRIMARY KEY (folio, sku)
);

CREATE INDEX ix_detalle_sku ON detalle_venta(sku);
CREATE INDEX ix_ventas_fecha ON ventas(fecha);

CREATE TABLE bitacora_detalle (
    id      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    momento TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
    usuario VARCHAR2(128) NOT NULL
);
