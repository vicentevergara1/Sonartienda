(() => {
  const fs = require("fs");
  const datos = JSON.parse(fs.readFileSync("mongodb/sonar.json", "utf8").replace(/^\uFEFF/, ""));
  const tienda = db.getSiblingDB("sonartienda_eft");
  let controles = 0;
  function comprobar(condicion, mensaje) {
    if (!condicion) throw new Error("Fallo: " + mensaje);
    print("OK " + (++controles) + " " + mensaje);
  }
  function rechazo(operacion, codigo, mensaje) {
    let observado = 0;
    try { operacion(); } catch (e) { observado = e.code; }
    comprobar(observado === codigo, mensaje + " (codigo " + codigo + ")");
  }
  const texto = { bsonType: "string", minLength: 1 };
  const entero = minimo => ({ bsonType: "int", minimum: minimo });
  const objeto = campos => ({
    bsonType: "object", required: Object.keys(campos),
    additionalProperties: false, properties: campos
  });
  const productos = objeto({
    _id: texto, nombre: texto, categoria: texto, precio: entero(1),
    stock: entero(0), minimo: entero(0)
  });
  const ventas = objeto({
    _id: entero(1),
    fecha: { bsonType: "string", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}$" },
    items: { bsonType: "array", minItems: 1, maxItems: 20, items: objeto({
      sku: texto, cantidad: { ...entero(1), maximum: 9999 }, precio_unitario: entero(1)
    }) }
  });

  print("MongoDB " + tienda.version() + " / mongosh " + version());
  comprobar(datos.productos.length === 4 && datos.ventas.length === 2, "exportacion de cuatro productos y dos ventas");
  const skus = new Set(datos.productos.map(p => p._id));
  comprobar(skus.size === 4 && datos.ventas.every(v =>
    v.items.every(i => skus.has(i.sku)) && new Set(v.items.map(i => i.sku)).size === v.items.length
  ), "referencias y SKU sin repetir por venta");

  function cargar(nombre, esquema) {
    const existente = tienda.getCollectionInfos({ name: nombre })[0];
    if (!existente) {
      tienda.createCollection(nombre, {
        validator: { $jsonSchema: esquema }, validationLevel: "strict", validationAction: "error"
      });
    } else if (JSON.stringify(existente.options.validator?.$jsonSchema) !== JSON.stringify(esquema) ||
               existente.options.validationAction !== "error" || existente.options.validationLevel !== "strict") {
      throw new Error("La coleccion " + nombre + " tiene otra configuracion. Use una base de prueba limpia.");
    }
    const coleccion = tienda.getCollection(nombre);
    if (coleccion.countDocuments({}) === 0) coleccion.insertMany(datos[nombre]);
    const registros = coleccion.find().sort({ _id: 1 }).toArray();
    comprobar(JSON.stringify(registros) === JSON.stringify(datos[nombre]), nombre + " coincide con Oracle");
  }
  cargar("productos", productos);
  cargar("ventas", ventas);
  tienda.ventas.createIndex({ fecha: 1 });

  const p = tienda.productos;
  const v = tienda.ventas;
  const temporal = { _id: "PRUEBA-01", nombre: "Funda", categoria: "Accesorio", precio: 1500, stock: 2, minimo: 1 };
  const creado = p.insertOne(temporal);
  try {
    comprobar(creado.insertedId === temporal._id, "CREATE PRUEBA-01");
    comprobar(p.findOne({ _id: temporal._id }).stock === 2, "READ stock=2");
    const cambio = p.updateOne({ _id: temporal._id, stock: 2 }, { $inc: { stock: -1 } });
    comprobar(cambio.modifiedCount === 1 && p.findOne({ _id: temporal._id }).stock === 1, "UPDATE stock=1");
    rechazo(() => p.updateOne({ _id: temporal._id }, { $set: { stock: -1 } }), 121, "stock negativo");
    rechazo(() => p.insertOne(temporal), 11000, "SKU duplicado");
  } finally {
    const borrado = p.deleteOne({ _id: temporal._id });
    comprobar(borrado.deletedCount === 1 && !p.findOne({ _id: temporal._id }), "DELETE sin documento residual");
  }
  rechazo(() => v.insertOne({ _id: 9999, fecha: datos.ventas[0].fecha, items: [] }), 121, "venta sin lineas");
  const alertas = p.find({ $expr: { $lte: ["$stock", "$minimo"] } }).sort({ _id: 1 }).toArray();
  comprobar(alertas.map(x => x._id).join(",") === "COL-01,VIN-01", "reposicion COL-01 y VIN-01");
  print("ALERTAS " + JSON.stringify(alertas));

  const resumen = v.aggregate([
    { $match: { fecha: { $gte: "2026-06-01T00:00:00", $lt: "2026-07-01T00:00:00" } } },
    { $unwind: "$items" },
    { $group: { _id: "$_id", unidades: { $sum: "$items.cantidad" },
      clp: { $sum: { $multiply: ["$items.cantidad", "$items.precio_unitario"] } } } },
    { $sort: { _id: 1 } }
  ]).toArray();
  print("VENTAS " + JSON.stringify(resumen));
  comprobar(resumen.length === 2 && resumen[0]._id === 1001 && resumen[0].clp === 62000 &&
    resumen[1]._id === 1002 && resumen[1].clp === 33000, "importes por folio");
  comprobar(resumen.reduce((s, x) => s + x.clp, 0) === 95000 &&
    resumen.reduce((s, x) => s + x.unidades, 0) === 6, "junio CLP 95000 y seis unidades");
  comprobar(p.countDocuments() === 4 && v.countDocuments() === 2, "estado final de ambas colecciones");
  print("MONGODB OK " + controles + " controles");
})();
