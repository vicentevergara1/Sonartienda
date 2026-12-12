"use strict";

const $ = selector => document.querySelector(selector);
const secciones = {
  vinilos: "Vinilos", cds: "CDs", dvds: "DVDs", blurays: "BluRays",
  tornamesas: "Tornamesas", accesorios: "Accesorios", funkos: "Funkos",
  libros: "Libros", otros: "Otros"
};
const seleccion = muestra.productos.map(p => ({ ...p, sku: p._id, secciones: ["seleccion"] }));
const productos = [...vitrina, ...seleccion];
const porSku = new Map(productos.map(p => [p.sku, p]));
const clave = "sonartienda.001d.v1";
const ventana = $("#ventana");
const campo = $("#buscar input");
const resultados = $("#resultados");
const pesos = valor => "$" + valor.toLocaleString("es-CL");
const limpio = texto => texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const texto = valor => String(valor).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const unidades = items => items.reduce((suma, i) => suma + i.cantidad, 0);
const importe = items => items.reduce((suma, i) => suma + i.cantidad * i.precio_unitario, 0);
const catalogo = nombre => "#/categorias/" + nombre + "/";
const ficha = p => "#/producto/" + p.sku + "/";
const inicial = () => ({ carrito: {}, ventas: [] });
let avisoId;
let estado = recuperar();
let ultimaSeccion = "vinilos";

function fechaValida(valor) {
  if (typeof valor !== "string" || valor.length !== 19) return false;
  const fecha = new Date(valor + "Z");
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 19) === valor;
}

function estadoValido(datos) {
  if (!Array.isArray(datos?.ventas) || !datos.carrito ||
      typeof datos.carrito !== "object" || Array.isArray(datos.carrito)) return false;
  const restantes = new Map(productos.map(p => [p.sku, p.stock]));
  let ultimoFolio = Math.max(...muestra.ventas.map(v => v._id));
  const cabe = (sku, n) => Number.isInteger(n) && n > 0 && n <= restantes.get(sku);
  for (const venta of datos.ventas) {
    if (venta?._id !== ultimoFolio + 1 || !fechaValida(venta.fecha) ||
        !Array.isArray(venta.items) || !venta.items.length || venta.items.length > 20) return false;
    ultimoFolio = venta._id;
    const vistos = new Set();
    for (const item of venta.items) {
      if (!item || vistos.has(item.sku) || !cabe(item.sku, item.cantidad) ||
          !Number.isInteger(item.precio_unitario) || item.precio_unitario < 1 ||
          item.precio_unitario > 999_999_999) return false;
      vistos.add(item.sku);
      restantes.set(item.sku, restantes.get(item.sku) - item.cantidad);
    }
  }
  const carrito = Object.entries(datos.carrito);
  return carrito.length <= 20 && carrito.every(([sku, n]) => cabe(sku, n));
}

function recuperar() {
  try {
    const datos = JSON.parse(localStorage.getItem(clave));
    if (estadoValido(datos)) return datos;
    if (datos !== null) avisar("Los datos locales son inconsistentes. Se muestran los saldos iniciales.");
  } catch { avisar("No se pudieron leer los datos locales. Se muestran los saldos iniciales."); }
  return inicial();
}

function guardar() {
  try { localStorage.setItem(clave, JSON.stringify(estado)); }
  catch { avisar("Los cambios durarán mientras esta pestaña siga abierta."); }
  totalCarro();
}

function saldo(p) {
  return p.stock - estado.ventas.reduce((s, venta) =>
    s + (venta.items.find(i => i.sku === p.sku)?.cantidad || 0), 0);
}

function lineas() {
  return Object.entries(estado.carrito).map(([sku, cantidad]) =>
    ({ sku, cantidad, precio_unitario: porSku.get(sku).precio }));
}

function totalCarro() {
  const items = lineas();
  $("#total").textContent = pesos(importe(items));
  $(".acciones").classList.toggle("con-total", items.length > 0);
  $(".carro").setAttribute("aria-label", "Abrir carrito, " + unidades(items) + " unidades, " + pesos(importe(items)));
}

function avisar(mensaje) {
  clearTimeout(avisoId);
  $("#aviso").textContent = mensaje;
  avisoId = setTimeout(() => { $("#aviso").textContent = ""; }, 3600);
}

function imagen(p) {
  if (p.imagen) return `<img src="assets/${p.imagen}" alt="${texto(p.nombre)}">`;
  return `<div class="arte ${p.sku}" aria-hidden="true"><b>${texto(p.nombre)}</b><small>${p.sku} · SONAR</small></div>`;
}

function tarjetas(lista) {
  return `<div class="grilla">${lista.map(p => `
    <a class="disco" href="${ficha(p)}" aria-label="${texto(p.nombre)}, ${pesos(p.precio)}">
      <div class="portada">${imagen(p)}${saldo(p) === 0 ? '<span class="agotado">Agotado</span>' : ''}</div>
      <div class="info">
        <span>${texto(p.categoria)}</span>
        <span class="nombre">${texto(p.nombre)}</span>
        <span class="precio">${pesos(p.precio)}</span>
      </div>
    </a>`).join("")}</div>`;
}

function detalle(p) {
  const [artista, ...titulo] = p.nombre.split(" – ");
  const disponibles = saldo(p);
  const limite = disponibles - (estado.carrito[p.sku] || 0);
  const seccion = p.secciones.includes(ultimaSeccion) ? ultimaSeccion : p.secciones[0];
  const relacionados = productos.filter(x => x !== p && x.secciones.includes(seccion)).slice(0, 4);
  return `
    <article class="detalle">
      <div class="foto-grande">${imagen(p)}</div>
      <div class="datos">
        <a class="texto" href="${catalogo(seccion)}">‹ Volver a ${secciones[seccion] || "la selección especial"}</a>
        <h1>${texto(p.nombre)}</h1>
        <p class="rubro">${texto(p.categoria)}</p>
        ${titulo.length ? `<p class="meta">${texto(artista)}<br>${texto(titulo.join(" – "))}</p>` : ""}
        <p class="meta">SKU: ${p.sku}</p>
        <h2>${disponibles ? "En Stock" : "Agotado"}</h2>
        <strong>${pesos(p.precio)}</strong>
        <p><b>Disponibilidad:</b> <span class="disponible">${disponibles} ${disponibles === 1 ? "unidad" : "unidades"}</span>
        ${estado.carrito[p.sku] ? " · En el carrito: " + estado.carrito[p.sku] : ""}</p>
        ${limite > 0 ? `
          <form id="agregar" class="comprar" data-sku="${p.sku}">
            <input type="number" name="cantidad" value="1" min="1" max="${limite}" step="1" required aria-label="Cantidad">
            <button class="primario">Añadir al carrito</button>
          </form>` : disponibles ? '<button class="primario" data-accion="carro">Ver carrito</button>' :
          '<button class="secundario" data-accion="panel">Consultar el inventario</button>'}
      </div>
    </article>
    ${relacionados.length ? '<section class="relacionados"><h2>Productos relacionados</h2>' + tarjetas(relacionados) + '</section>' : ''}`;
}

function coincidencias(valor) {
  const terminos = limpio(valor).split(/\s+/);
  return productos.filter(p => {
    const contenido = limpio([p.nombre, p.sku, p.categoria].join(" "));
    return terminos.every(t => contenido.includes(t));
  });
}

function sugerencias() {
  if (!campo.value.trim()) { resultados.hidden = true; return; }
  const lista = coincidencias(campo.value);
  resultados.innerHTML = lista.length ? lista.slice(0,5).map(p =>
    `<a href="${ficha(p)}">${imagen(p)}<span>${texto(p.nombre)}</span><b>${pesos(p.precio)}</b></a>`
  ).join("") + `<button type="submit">Ver todos los resultados (${lista.length})</button>`
    : "<p>No encontramos productos. Prueba con otro artista o título.</p>";
  resultados.hidden = false;
}

function menu(abierto) {
  $("#categorias").classList.toggle("abierto", abierto);
  $(".menu").setAttribute("aria-expanded", String(abierto));
}

function pintar() {
  const [, accion, valor] = location.hash.split("/");
  let consulta = "";
  if (accion === "buscar") {
    try { consulta = decodeURIComponent(valor || "").trim(); } catch { consulta = ""; }
  }
  const producto = accion === "producto" && porSku.get(valor);
  const seccion = accion === "categorias" && (Object.hasOwn(secciones, valor) || valor === "seleccion") ? valor : "vinilos";
  const titulo = producto ? producto.nombre : consulta ? "Resultados para “" + consulta + "”"
    : seccion === "seleccion" ? "SELECCIÓN ESPECIAL" : secciones[seccion].toUpperCase();
  const nav = Object.entries(secciones).map(([id,nombre]) =>
    `<a href="${catalogo(id)}" ${!producto && !consulta && id === seccion ? 'aria-current="page"' : ""}>${nombre}</a>`
  ).join("");
  $("#categorias").innerHTML = "<div>" + nav + "</div>";
  $("#explorar").innerHTML = nav;
  document.title = titulo + " – Sonar Tienda";
  campo.value = consulta;
  resultados.hidden = true;
  document.body.classList.toggle("ficha", !!producto);
  if (producto) {
    $("#principal").innerHTML = detalle(producto);
  } else {
    ultimaSeccion = seccion;
    const lista = consulta ? coincidencias(consulta) : productos.filter(p => p.secciones.includes(seccion));
    $("#principal").innerHTML = `<h1>${texto(titulo)}</h1>` + (lista.length ? tarjetas(lista) :
      '<div class="vacio"><p>No hay coincidencias. Prueba con otro artista, título o código.</p><a class="secundario" href="#/categorias/vinilos/">Volver a Vinilos</a></div>');
  }
  totalCarro();
}

function abrir(titulo, contenido, lateral=false) {
  ventana.classList.toggle("lateral", lateral);
  ventana.querySelector(".interior").innerHTML = `
    <div class="cima">
      <h2 id="titulo-dialogo">${titulo}</h2>
      <button data-accion="cerrar" aria-label="Cerrar">×</button>
    </div>${contenido}`;
  if (!ventana.open) ventana.showModal();
  else ventana.focus({ preventScroll: true });
  ventana.scrollTop = 0;
}

function carrito() {
  const items = lineas();
  if (!items.length) {
    abrir("Carrito", '<div class="vacio"><p>Tu carrito está vacío.</p><button class="primario" data-accion="cerrar">Seguir viendo productos</button></div>', true);
    return;
  }
  abrir("Carrito", items.map(i => {
    const p = porSku.get(i.sku);
    return `<div class="linea">
      ${imagen(p)}
      <div>
        <a href="${ficha(p)}">${texto(p.nombre)}</a>
        <b>${i.cantidad} × ${pesos(p.precio)}</b>
        <div class="cantidad" data-sku="${p.sku}">
          <button data-accion="menos" aria-label="Restar unidad" ${i.cantidad <= 1 ? "disabled" : ""}>−</button>
          <output>${i.cantidad}</output>
          <button data-accion="mas" aria-label="Sumar unidad" ${i.cantidad >= saldo(p) ? "disabled" : ""}>+</button>
        </div>
      </div>
      <button class="borrar" data-accion="quitar" data-sku="${p.sku}" aria-label="Quitar ${texto(p.nombre)}">×</button>
    </div>`;
  }).join("") + `
    <div class="resumen">
      <div class="total">Total <span>${pesos(importe(items))}</span></div>
      <p class="nota">Compra simulada, sin cobros ni envíos.</p>
      <p class="error" role="alert"></p>
      <button class="primario" data-accion="confirmar">Finalizar compra</button>
      <button class="secundario" data-accion="cerrar">Seguir comprando</button>
    </div>`, true);
}

function confirmar() {
  const items = lineas();
  if (!items.length || items.length > 20) return;
  const invalido = items.find(i => !Number.isInteger(i.cantidad) || i.cantidad < 1 || i.cantidad > saldo(porSku.get(i.sku)));
  if (invalido) {
    $("#ventana .error").textContent = "Revisa la cantidad de " + invalido.sku + ". La venta no se registró.";
    return;
  }
  const folios = [...muestra.ventas, ...estado.ventas].map(v => v._id);
  const ahora = new Date();
  const fecha = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000).toISOString().slice(0,19);
  const venta = { _id: Math.max(...folios) + 1, fecha, items };
  estado = { carrito: {}, ventas: [...estado.ventas, venta] };
  guardar();
  pintar();
  comprobante(venta, true);
}

function comprobante(venta, nueva=false) {
  const esMuestra = muestra.ventas.includes(venta);
  const total = importe(venta.items);
  abrir("Comprobante " + venta._id, `
    ${nueva ? '<p class="avance">Compra simulada registrada.</p>' : ""}
    <p class="nota">${venta.fecha.slice(0,10).split("-").reverse().join("/")} · ${esMuestra ? "Venta en tienda" : "Pedido en línea sin cobro"}</p>
    <table>
      <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
      <tbody>${venta.items.map(i => `<tr><td>${texto(porSku.get(i.sku).nombre)}<small>${i.sku}</small></td>
        <td>${i.cantidad}</td><td>${pesos(i.precio_unitario)}</td><td>${pesos(i.precio_unitario * i.cantidad)}</td></tr>`).join("")}</tbody>
    </table>
    <div class="total">Total <span>${pesos(total)}</span></div>
    <details>
      <summary>Ver documento JSON</summary>
      ${esMuestra ? '<p class="nota">La página calcula y añade el campo <b>total</b> solo en esta vista. El archivo original conserva el folio, la fecha y los productos.</p>' : ""}
      <pre>${texto(JSON.stringify({ ...venta, total }, null, 2))}</pre>
    </details>
    <div class="botones">
      <button data-accion="panel" class="primario">Ver ventas y stock</button>
      <a class="secundario" href="#/categorias/vinilos/">Volver a Vinilos</a>
    </div>`);
}

function panel() {
  const ventas = [...muestra.ventas, ...estado.ventas];
  const items = ventas.flatMap(v => v.items);
  const alertas = productos.filter(p => saldo(p) <= p.minimo);
  abrir("Ventas y stock", `
    <div class="cifras">
      <div><strong>${pesos(importe(items))}</strong><small>Ventas acumuladas</small></div>
      <div><strong>${ventas.length}</strong><small>Comprobantes</small></div>
      <div><strong>${unidades(items)}</strong><small>Unidades vendidas</small></div>
      <div><strong>${alertas.length}</strong><small>Por reponer</small></div>
    </div>
    <div class="botones">
      <a class="primario" href="#/categorias/seleccion/">Selección especial</a>
      <button class="secundario" data-accion="reiniciar">Restablecer datos</button>
    </div>
    <h3>Comprobantes</h3>
    <table>
      <thead><tr><th>Folio y origen</th><th>Unidades</th><th>Total</th></tr></thead>
      <tbody>${ventas.reverse().map(v => `<tr>
        <td><button data-accion="folio" data-folio="${v._id}">#${v._id} · ${muestra.ventas.includes(v) ? "Tienda" : "En línea"} ›</button></td>
        <td>${unidades(v.items)}</td><td>${pesos(importe(v.items))}</td></tr>`).join("")}</tbody>
    </table>
    <div class="fila"><h3>Inventario</h3><select id="filtro" aria-label="Filtrar inventario">
      <option value="usados">Selección y ventas</option>
      <option value="alertas">Por reponer</option>
      <option value="todos">Todos los productos</option>
    </select></div>
    <table><thead><tr><th>Producto</th><th>Stock</th><th>Mínimo</th><th>Estado</th></tr></thead>
      <tbody id="inventario"></tbody></table>
    <p class="fuente">Hay que reponer cuando el stock es menor o igual al mínimo.</p>`);
  const usados = new Set(items.map(i => i.sku));
  function inventario() {
    const filtro = $("#filtro").value;
    const lista = filtro === "alertas" ? alertas : filtro === "todos" ? productos :
      [...seleccion, ...vitrina.filter(p => usados.has(p.sku))];
    $("#inventario").innerHTML = lista.map(p => `<tr>
      <td><a href="${ficha(p)}">${texto(p.nombre)}</a><small>${p.sku}</small></td>
      <td>${saldo(p)}</td><td>${p.minimo}</td>
      <td>${saldo(p) <= p.minimo ? '<span class="alerta">Reponer</span>' : 'Disponible'}</td></tr>`).join("");
  }
  $("#filtro").addEventListener("change", inventario);
  inventario();
}

function navegar() {
  ventana.close();
  menu(false);
  pintar();
  window.scrollTo(0,0);
}

document.addEventListener("submit", e => {
  e.preventDefault();
  if (e.target.id === "buscar") {
    const valor = campo.value.trim();
    if (valor) {
      const destino = "#/buscar/" + encodeURIComponent(valor);
      if (location.hash === destino) navegar();
      else location.hash = destino;
      campo.blur();
    }
  }
  if (e.target.id === "agregar") {
    const sku = e.target.dataset.sku;
    const cantidad = Number(e.target.elements.cantidad.value);
    if (!estado.carrito[sku] && lineas().length >= 20) {
      avisar("El carrito admite hasta 20 productos distintos.");
      return;
    }
    const solicitadas = (estado.carrito[sku] || 0) + cantidad;
    if (!Number.isInteger(cantidad) || cantidad < 1 || solicitadas > saldo(porSku.get(sku))) return;
    estado.carrito[sku] = solicitadas;
    guardar();
    pintar();
    carrito();
  }
});

document.addEventListener("click", e => {
  const enlace = e.target.closest("a");
  if (!e.target.closest("#buscar") || enlace) resultados.hidden = true;
  if (!e.target.closest(".menu")) menu(false);
  if (enlace?.hash === "#principal") {
    e.preventDefault();
    $("#principal").focus({ preventScroll: true });
    $("#principal").scrollIntoView();
    return;
  }
  if (enlace && enlace.hash && enlace.hash === location.hash) {
    e.preventDefault();
    navegar();
  }
  // Al confirmar con doble clic, el segundo puede caer fuera del comprobante.
  if (e.target === ventana && e.detail === 1) {
    const r = ventana.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) ventana.close();
  }
  const boton = e.target.closest("[data-accion]");
  if (!boton) return;
  const accion = boton.dataset.accion;
  switch (accion) {
    case "subir": window.scrollTo(0,0); break;
    case "menu": menu(boton.getAttribute("aria-expanded") !== "true"); break;
    case "panel": panel(); break;
    case "carro": carrito(); break;
    case "cerrar": ventana.close(); break;
    case "folio": comprobante([...muestra.ventas, ...estado.ventas].find(v => v._id === Number(boton.dataset.folio))); break;
    case "confirmar": confirmar(); break;
    case "quitar":
    case "menos":
    case "mas": {
      const sku = boton.closest("[data-sku]").dataset.sku;
      const nuevo = estado.carrito[sku] + (accion === "mas" ? 1 : -1);
      if (accion === "quitar") delete estado.carrito[sku];
      else if (nuevo >= 1 && nuevo <= saldo(porSku.get(sku))) estado.carrito[sku] = nuevo;
      const scroll = ventana.scrollTop;
      guardar();
      pintar();
      carrito();
      ventana.scrollTop = scroll;
      if (accion !== "quitar") {
        ventana.querySelector(`.cantidad[data-sku="${sku}"] [data-accion="${accion}"]`).focus({ preventScroll: true });
      }
      break;
    }
    case "reiniciar":
      abrir("¿Restablecer los datos?", `<p>Se vaciará el carrito y se quitarán las compras simuladas. Los folios 1001 y 1002 se conservarán.</p>
        <div class="botones"><button class="primario" data-accion="restaurar">Sí, restablecer</button><button class="secundario" data-accion="panel">Cancelar</button></div>`);
      break;
    case "restaurar":
      estado = inicial();
      guardar();
      location.hash = catalogo("vinilos");
      navegar();
      avisar("Se recuperaron los saldos iniciales.");
      break;
  }
});

campo.addEventListener("input", sugerencias);
campo.addEventListener("focus", sugerencias);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { resultados.hidden = true; menu(false); }
  if (e.target === campo && e.key === "ArrowDown" && !resultados.hidden) {
    e.preventDefault();
    resultados.querySelector("a")?.focus();
  }
});
window.addEventListener("hashchange", navegar);
window.addEventListener("storage", e => {
  if (e.key !== clave) return;
  estado = recuperar();
  ventana.close();
  pintar();
  avisar("Se actualizaron los datos desde otra pestaña.");
});
window.addEventListener("scroll", () => { $(".subir").hidden = window.scrollY < 500; }, {passive:true});
pintar();
