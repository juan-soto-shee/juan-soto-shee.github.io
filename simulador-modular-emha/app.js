"use strict";

const etapas = [
  {
    id: "alimentacion", nombre: "Alimentación", descripcion: "Define el caudal y la granulometría del mineral fresco.",
    variables: ["feed", "F80", "nu"], corrientes: [["alimentacion", "Mineral fresco"]]
  },
  {
    id: "harnero", nombre: "Harnero inicial", descripcion: "Separa el mineral fresco en gruesos para CH1 y finos para CH2.",
    variables: ["apA", "fac", "al", "bf"],
    corrientes: [["alimentacion", "Alimentación del harnero"], ["gruesos", "Gruesos → CH1"], ["finos", "Finos → CH2"]]
  },
  {
    id: "ch1", nombre: "Chancado primario", descripcion: "CH1 recibe la corriente gruesa del harnero.",
    variables: ["css1", "Wi1", "b1", "cap1", "pw1", "k1f", "k2f"],
    corrientes: [["gruesos", "Entrada CH1"], ["primario", "Descarga CH1"]], chancador: 1
  },
  {
    id: "ch2", nombre: "Chancado secundario", descripcion: "CH2 recibe la corriente fina del harnero.",
    variables: ["css2", "Wi2", "b2", "capSec", "pw2", "k1f", "k2f"],
    corrientes: [["finos", "Entrada CH2"], ["secundario", "Descarga CH2"]], chancador: 2
  },
  {
    id: "producto", nombre: "Producto combinado", descripcion: "Reúne las descargas de ambos chancadores y revisa el balance de masa.",
    variables: [], corrientes: [["primario", "Descarga CH1"], ["secundario", "Descarga CH2"], ["producto", "Producto combinado"]]
  }
];

const elemento = id => document.getElementById(id);
const estado = { ...valoresIniciales };
const formateadores = new Map();
let etapaActiva;

function formato(valor, decimales = 2) {
  if (valor === null || !Number.isFinite(valor)) return "—";
  if (!formateadores.has(decimales)) {
    formateadores.set(decimales, new Intl.NumberFormat("es-CL", { maximumFractionDigits: decimales }));
  }
  return formateadores.get(decimales).format(valor);
}

function crearEnlace(etapa, tarjeta) {
  const enlace = document.createElement("a");
  enlace.href = "#" + etapa.id;
  if (!tarjeta) {
    enlace.textContent = etapa.nombre;
    return enlace;
  }
  const titulo = document.createElement("strong");
  titulo.textContent = etapa.nombre;
  const descripcion = document.createElement("small");
  descripcion.textContent = etapa.descripcion;
  enlace.append(titulo, descripcion);
  return enlace;
}

function mostrarResultados() {
  const resultado = simularPlanta(estado);
  elemento("corrientes").replaceChildren(...etapaActiva.corrientes.map(([id, nombre]) => {
    const fila = document.createElement("tr");
    for (const dato of [nombre, formato(sum(resultado[id])), formato(sizeAt(resultado[id], .8))]) {
      fila.insertCell().textContent = dato;
    }
    return fila;
  }));

  const indicadores = [];
  if (etapaActiva.id === "harnero") {
    indicadores.push(["Residuo de masa (t/h)", formato(sum(resultado.alimentacion) - sum(resultado.gruesos) - sum(resultado.finos), 8)]);
  }
  if (etapaActiva.chancador) {
    const numero = etapaActiva.chancador;
    const entrada = resultado[etapaActiva.corrientes[0][0]];
    const salida = resultado[etapaActiva.corrientes[1][0]];
    const f80 = sizeAt(entrada, .8);
    const p80 = sizeAt(salida, .8);
    const potencia = bondW(f80, p80, estado["Wi" + numero]) * sum(entrada);
    indicadores.push(
      ["Razón de reducción R80", formato(p80 ? f80 / p80 : null)],
      ["Utilización de capacidad nominal", formato(100 * sum(entrada) / estado[numero === 1 ? "cap1" : "capSec"]) + " %"],
      ["Potencia estimada / instalada", formato(potencia) + " / " + formato(estado["pw" + numero]) + " kW"]
    );
  }
  if (etapaActiva.id === "producto") {
    const pasante = passAt(resultado.producto, TARGET);
    indicadores.push(
      ["Residuo global de masa (t/h)", formato(sum(resultado.alimentacion) - sum(resultado.producto), 8)],
      ["Pasante a 19,05 mm", pasante === null ? "—" : formato(100 * pasante) + " %"]
    );
  }
  elemento("indicadores").replaceChildren(...indicadores.flatMap(([nombre, valor]) => {
    const termino = document.createElement("dt");
    const dato = document.createElement("dd");
    termino.textContent = nombre;
    dato.textContent = valor;
    return [termino, dato];
  }));
}

function mostrarVariables() {
  elemento("controls").hidden = etapaActiva.variables.length === 0;
  elemento("variables").replaceChildren(...etapaActiva.variables.map(id => {
    const propiedad = parametros[id];
    const etiqueta = document.createElement("label");
    etiqueta.textContent = propiedad.unit ? propiedad.label + " (" + propiedad.unit + ")" : propiedad.label;
    if (id === "k1f" || id === "k2f") etiqueta.append(" · ambos chancadores");
    const campo = document.createElement("input");
    campo.type = "number";
    campo.min = propiedad.min;
    campo.max = propiedad.max;
    campo.step = "any";
    campo.required = true;
    campo.value = estado[id];
    campo.addEventListener("input", () => {
      if (!campo.validity.valid) return;
      estado[id] = campo.valueAsNumber;
      mostrarResultados();
    });
    campo.addEventListener("blur", () => {
      if (!campo.validity.valid) campo.value = estado[id];
    });
    etiqueta.append(campo);
    return etiqueta;
  }));
}

function configurarEnlace(id, etapa, prefijo, sufijo) {
  const enlace = elemento(id);
  enlace.href = "#" + etapa.id;
  enlace.textContent = prefijo + etapa.nombre + sufijo;
}

function navegar() {
  const id = location.hash.slice(1);
  const indice = etapas.findIndex(etapa => etapa.id === id);
  etapaActiva = etapas[indice];
  elemento("portada").hidden = Boolean(etapaActiva);
  elemento("circuito").hidden = !etapaActiva;
  if (!etapaActiva) return;

  elemento("etapa-titulo").textContent = etapaActiva.nombre;
  elemento("etapa-descripcion").textContent = etapaActiva.descripcion;
  for (const enlace of elemento("etapas").children) {
    if (enlace.hash === location.hash) enlace.setAttribute("aria-current", "page");
    else enlace.removeAttribute("aria-current");
  }
  const portada = { id: "portada", nombre: "Portada" };
  configurarEnlace("anterior", etapas[indice - 1] ?? portada, "← ", "");
  configurarEnlace("siguiente", etapas[indice + 1] ?? portada, "", " →");
  mostrarVariables();
  mostrarResultados();
  window.scrollTo(0, 0);
}

elemento("tarjetas").append(...etapas.map(etapa => crearEnlace(etapa, true)));
elemento("etapas").append(...etapas.map(etapa => crearEnlace(etapa, false)));
elemento("variables").addEventListener("submit", evento => evento.preventDefault());
elemento("reiniciar").addEventListener("click", () => {
  Object.assign(estado, valoresIniciales);
  mostrarVariables();
  mostrarResultados();
});
window.addEventListener("hashchange", navegar);
navegar();
