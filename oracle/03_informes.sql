CREATE OR REPLACE FUNCTION f_ingresos(p_desde DATE, p_hasta DATE) RETURN NUMBER IS
    v_total NUMBER;
BEGIN
    IF p_desde IS NULL OR p_hasta IS NULL OR p_desde >= p_hasta THEN
        RAISE_APPLICATION_ERROR(-20008, 'Intervalo no valido');
    END IF;
    SELECT NVL(SUM(d.cantidad * d.precio_unitario), 0) INTO v_total
    FROM ventas v JOIN detalle_venta d ON d.folio = v.folio
    WHERE v.fecha >= p_desde AND v.fecha < p_hasta;
    RETURN v_total;
END;
/
SHOW ERRORS

CREATE OR REPLACE FUNCTION f_alertas RETURN NUMBER IS
    v_total NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_total FROM productos WHERE stock <= minimo;
    RETURN v_total;
END;
/
SHOW ERRORS

CREATE OR REPLACE PROCEDURE p_informe(p_desde DATE, p_hasta DATE) IS
    CURSOR c_categorias IS
        SELECT DISTINCT categoria FROM productos ORDER BY categoria;
    CURSOR c_productos(p_categoria VARCHAR2, p_inicio DATE, p_fin DATE) IS
        SELECT p.sku, p.stock, p.minimo, NVL(SUM(m.cantidad), 0) unidades,
               NVL(SUM(m.cantidad * m.precio_unitario), 0) monto
        FROM productos p
        LEFT JOIN (
            SELECT d.sku, d.cantidad, d.precio_unitario
            FROM ventas v JOIN detalle_venta d ON d.folio = v.folio
            WHERE v.fecha >= p_inicio AND v.fecha < p_fin
        ) m ON m.sku = p.sku
        WHERE p.categoria = p_categoria
        GROUP BY p.sku, p.stock, p.minimo
        ORDER BY monto DESC, p.sku;
    v_total NUMBER;
    v_subtotal NUMBER;
BEGIN
    v_total := f_ingresos(p_desde, p_hasta);
    FOR c IN c_categorias LOOP
        v_subtotal := 0;
        FOR p IN c_productos(c.categoria, p_desde, p_hasta) LOOP
            v_subtotal := v_subtotal + p.monto;
            DBMS_OUTPUT.PUT_LINE(p.sku || ' unidades=' || p.unidades || ' CLP=' || p.monto ||
                ' stock_actual=' || p.stock || CASE WHEN p.stock <= p.minimo THEN ' REPONER' END);
        END LOOP;
        DBMS_OUTPUT.PUT_LINE(c.categoria || ' CLP=' || v_subtotal);
    END LOOP;
    DBMS_OUTPUT.PUT_LINE('TOTAL CLP=' || v_total || ' alertas_actuales=' || f_alertas);
END;
/
SHOW ERRORS

CREATE OR REPLACE PROCEDURE p_cierre IS
    v_inicio DATE;
    v_fin DATE;
BEGIN
    SELECT NVL(TRUNC(MIN(fecha)), TRUNC(SYSDATE)), NVL(TRUNC(MAX(fecha)), TRUNC(SYSDATE)) + 1
    INTO v_inicio, v_fin FROM ventas;
    p_informe(v_inicio, v_fin);
END;
/
SHOW ERRORS
