CREATE OR REPLACE TRIGGER tr_detalle_fila
BEFORE INSERT OR UPDATE OR DELETE ON detalle_venta
FOR EACH ROW
DECLARE
    v_stock productos.stock%TYPE;
    e_sin_stock EXCEPTION;
BEGIN
    IF UPDATING OR DELETING THEN
        RAISE_APPLICATION_ERROR(-20006, 'El detalle de una venta es inmutable');
    END IF;
    IF :NEW.cantidad IS NULL OR :NEW.cantidad NOT BETWEEN 1 AND 9999
       OR :NEW.cantidad <> TRUNC(:NEW.cantidad) THEN
        RAISE_APPLICATION_ERROR(-20001, 'Cantidad entera entre 1 y 9999 requerida');
    END IF;

    SELECT stock, precio INTO v_stock, :NEW.precio_unitario
    FROM productos WHERE sku = :NEW.sku FOR UPDATE;

    IF v_stock < :NEW.cantidad THEN
        RAISE e_sin_stock;
    END IF;

    UPDATE productos
    SET stock = stock - :NEW.cantidad
    WHERE sku = :NEW.sku;
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20002, 'SKU inexistente: ' || :NEW.sku);
    WHEN e_sin_stock THEN
        RAISE_APPLICATION_ERROR(-20003, 'Stock insuficiente: ' || :NEW.sku);
END;
/
SHOW ERRORS

CREATE OR REPLACE TRIGGER tr_detalle_sentencia
AFTER INSERT ON detalle_venta
BEGIN
    INSERT INTO bitacora_detalle (usuario)
    VALUES (SYS_CONTEXT('USERENV', 'SESSION_USER'));
END;
/
SHOW ERRORS

CREATE OR REPLACE PACKAGE pkg_ventas AS
    TYPE t_linea IS RECORD (sku productos.sku%TYPE, cantidad NUMBER);
    TYPE t_carrito IS VARRAY(20) OF t_linea;

    FUNCTION linea(p_sku VARCHAR2, p_cantidad NUMBER) RETURN t_linea;
    PROCEDURE registrar(p_folio NUMBER, p_fecha DATE, p_items t_carrito);
END pkg_ventas;
/
SHOW ERRORS

CREATE OR REPLACE PACKAGE BODY pkg_ventas AS
    FUNCTION linea(p_sku VARCHAR2, p_cantidad NUMBER) RETURN t_linea IS
        v_linea t_linea;
    BEGIN
        v_linea.sku := UPPER(TRIM(p_sku));
        v_linea.cantidad := p_cantidad;
        RETURN v_linea;
    END;

    FUNCTION cabecera(p_folio NUMBER, p_fecha DATE) RETURN ventas%ROWTYPE IS
        v_venta ventas%ROWTYPE;
    BEGIN
        IF p_fecha IS NULL OR p_folio IS NULL OR p_folio NOT BETWEEN 1 AND 999999999
           OR p_folio <> TRUNC(p_folio) THEN
            RAISE_APPLICATION_ERROR(-20007, 'Folio o fecha no validos');
        END IF;
        v_venta.folio := p_folio;
        v_venta.fecha := p_fecha;
        RETURN v_venta;
    END;

    PROCEDURE registrar(p_folio NUMBER, p_fecha DATE, p_items t_carrito) IS
        v_venta ventas%ROWTYPE;
    BEGIN
        SAVEPOINT inicio_venta;
        IF p_items IS NULL OR p_items.COUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20004, 'Carrito vacio');
        END IF;
        v_venta := cabecera(p_folio, p_fecha);
        INSERT INTO ventas VALUES v_venta;
        FOR i IN 1 .. p_items.COUNT LOOP
            INSERT INTO detalle_venta(folio, sku, cantidad)
            VALUES (p_folio, p_items(i).sku, p_items(i).cantidad);
        END LOOP;
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN
            ROLLBACK TO inicio_venta;
            RAISE_APPLICATION_ERROR(-20005, 'Folio o SKU repetido en la venta');
        WHEN OTHERS THEN
            ROLLBACK TO inicio_venta;
            RAISE;
    END;
END pkg_ventas;
/
SHOW ERRORS
