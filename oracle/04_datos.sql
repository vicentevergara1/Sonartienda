INSERT INTO productos VALUES ('VIN-01', 'Lado Sur', 'Vinilo', 25000, 5, 3);
INSERT INTO productos VALUES ('VIN-02', 'Latitud', 'Vinilo', 30000, 6, 2);
INSERT INTO productos VALUES ('CD-01', 'Mar Adentro', 'CD', 12000, 4, 2);
INSERT INTO productos VALUES ('COL-01', 'Pin Estrella', 'Coleccionable', 4000, 3, 2);

BEGIN
    pkg_ventas.registrar(1001, DATE '2026-06-10', pkg_ventas.t_carrito(
        pkg_ventas.linea('VIN-01', 2), pkg_ventas.linea('CD-01', 1)));
    pkg_ventas.registrar(1002, DATE '2026-06-11', pkg_ventas.t_carrito(
        pkg_ventas.linea('VIN-01', 1), pkg_ventas.linea('COL-01', 2)));
END;
/
COMMIT;
