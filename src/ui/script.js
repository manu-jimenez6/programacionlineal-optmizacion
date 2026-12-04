const tabs = [...document.querySelectorAll('[role="tab"]')];
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activateTab(tab));
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        activateTab(tabs[next]); tabs[next].focus();
      });
    });
    function activateTab(selected) {
      tabs.forEach(tab => {
        const active = tab === selected;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
      });
    }

    const constraintList = document.getElementById('constraint-list');
    document.getElementById('add-constraint').addEventListener('click', () => {
      const rowNumber = constraintList.children.length + 1;
      const row = document.createElement('div');
      row.className = 'constraint-row';
      row.innerHTML = `<input class="field" type="number" aria-label="Coeficiente X1 de restricción ${rowNumber}" placeholder="0"><input class="field" type="number" aria-label="Coeficiente X2 de restricción ${rowNumber}" placeholder="0"><select aria-label="Operador de restricción ${rowNumber}"><option>≤</option><option>≥</option><option>=</option></select><input class="field" type="number" aria-label="Lado derecho de restricción ${rowNumber}" placeholder="0"><button class="delete-row" type="button" aria-label="Eliminar restricción ${rowNumber}" title="Eliminar fila">⌫</button>`;
      constraintList.append(row);
    });
    constraintList.addEventListener('click', event => {
      const button = event.target.closest('.delete-row');
      if (button) button.closest('.constraint-row').remove();
    });
    document.getElementById('clear-all').addEventListener('click', () => {
      document.querySelectorAll('#problem-form input[type="number"]').forEach(input => input.value = '');
      constraintList.replaceChildren();
    });

    const objectiveFields = document.getElementById('objective-fields');
    document.getElementById('add-variable').addEventListener('click', () => {
      const count = objectiveFields.querySelectorAll('.variable-label').length + 1;
      const plus = document.createElement('span'); plus.className = 'operator-plus'; plus.textContent = '+';
      const input = document.createElement('input'); input.className = 'field objective-input'; input.type = 'number'; input.placeholder = '0'; input.setAttribute('aria-label', `Coeficiente de X${count}`);
      const label = document.createElement('span'); label.className = 'variable-label'; label.textContent = `X${count}`;
      objectiveFields.append(plus, input, label);
    });
    document.getElementById('remove-variable').addEventListener('click', () => {
      const labels = objectiveFields.querySelectorAll('.variable-label');
      if (labels.length <= 1) return;
      const lastLabel = labels[labels.length - 1];
      lastLabel.previousElementSibling.remove(); // coefficient
      lastLabel.previousElementSibling.remove(); // plus sign
      lastLabel.remove();
    });

    function updateSimplexTable() {
      const method = document.querySelector('input[name="method"]:checked').value;
      document.getElementById('table-method-label').textContent = method === 'bigm' ? 'Método Gran M' : 'Método Simplex Revisado';
      document.getElementById('step-iterations').innerHTML = '<p class="step-empty">Resuelve el problema con este método para ver sus iteraciones.</p>';
      document.getElementById('standard-form-content').textContent = '';
      document.getElementById('standard-form-block').hidden = true;
      document.querySelector('.status').textContent = method === 'bigm'
        ? 'Gran M · solución directa'
        : 'Simplex revisado · solución directa';
    }
    document.querySelectorAll('input[name="method"]').forEach(radio => radio.addEventListener('change', updateSimplexTable));
    updateSimplexTable();

let mostrarDecimal = false;
let ultimoResultado = null;
let ultimoModelo = null;
let ultimoGrafico = null;
let ultimoPaso = null;
let ultimaSensibilidad = null;
let indicePasoActual = 0;
const formatoNumero = valor => {
  if (valor === null || valor === undefined) return '—';
  const texto = String(valor);
  if (!mostrarDecimal || !texto.includes('/')) return texto;
  const [numerador, denominador] = texto.split('/').map(Number);
  if (!Number.isFinite(numerador / denominador)) return texto;
  return (numerador / denominador).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
};
const formatoTexto = valor => mostrarDecimal
  ? String(valor ?? '').replace(/-?\d+\/\d+/g, fraccion => formatoNumero(fraccion))
  : String(valor ?? '');
const escapar = valor => String(valor).replace(/[&<>"']/g, caracter => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[caracter]));

function renderResultado(result, modelo = ultimoModelo) {
  if (!result || result.estado !== 'optimo') return;
  document.getElementById('solution-variables').innerHTML = Object.entries(result.variables)
    .map(([nombre, valor]) => `<article class="metric-card direct-variable-card"><p class="metric-label">Variable de decisión · ${escapar(nombre)}</p><p class="metric-value">${formatoNumero(valor)}</p><small>unidades</small></article>`).join('');
  document.getElementById('solution-z').textContent = formatoNumero(result.z);
  const sentido = modelo?.funcion_objetivo?.sentido || 'maximizar';
  document.getElementById('direct-subtitle').textContent = `Solución óptima para el modelo de ${sentido === 'minimizar' ? 'minimización' : 'maximización'}.`;
  document.getElementById('z-qualifier').textContent = `${sentido === 'minimizar' ? 'mínimo' : 'máximo'} alcanzado`;
  document.getElementById('solution-status').textContent = '✓ Solución factible';
  const variableNames = modelo?.variables?.map(variable => variable.nombre) || Object.keys(result.variables);
  const coefficients = modelo?.funcion_objetivo?.coeficientes || [];
  const terms = variableNames.map((nombre, index) => {
    const coefficient = Number(coefficients[index] ?? 0);
    const value = result.variables[nombre];
    if (!coefficient || value === undefined) return null;
    const sign = coefficient < 0 ? '−' : '+';
    return { sign, term: `${formatoNumero(String(Math.abs(coefficient)))}(${formatoNumero(value)})` };
  }).filter(Boolean);
  const expression = terms.length
    ? `Z = ${terms.map((item, index) => `${index && item.sign === '+' ? '+ ' : index ? '− ' : item.sign === '−' ? '−' : ''}${item.term}`).join(' ')} = ${formatoNumero(result.z)}`
    : `Z = ${formatoNumero(result.z)}`;
  document.getElementById('objective-calculation').textContent = expression;

  let binding = [], available = [];
  document.getElementById('constraint-results').innerHTML = result.restricciones.map((restriction, index) => {
    const slack = Number(restriction.holgura_exceso);
    const isBinding = slack === 0;
    if (isBinding) binding.push(restriction.nombre);
    else available.push({
      nombre: restriction.nombre,
      valor: formatoNumero(restriction.holgura_exceso),
      clase: modelo?.restricciones?.[index]?.operador === '>=' ? 'exceso' : 'holgura',
    });
    return `<tr><td><strong>${escapar(restriction.nombre)}</strong></td><td>${formatoNumero(restriction.lado_derecho)}</td><td>${formatoNumero(restriction.usado)}</td><td>${formatoNumero(restriction.holgura_exceso)}</td><td><span class="pill resource-pill ${isBinding ? 'binding' : 'nonbinding'}">${isBinding ? 'Vinculante' : 'No vinculante'}</span></td></tr>`;
  }).join('');
  const reading = [];
  if (binding.length) reading.push(`${binding.join(' y ')} ${binding.length > 1 ? 'se utilizan' : 'se utiliza'} por completo.`);
  available.forEach(item => reading.push(`${item.nombre} ${item.clase === 'exceso' ? `supera el mínimo en ${item.valor} unidades` : `conserva ${item.valor} unidades disponibles`}.`));
  document.getElementById('solution-reading').textContent = reading.join(' ') || 'Todas las restricciones se satisfacen en el punto óptimo.';
}

function renderDirectoPendiente() {
  if (ultimoResultado) return;
  const variables = [...objectiveFields.querySelectorAll('.variable-label')].map(label => label.textContent);
  const objectiveValues = [...objectiveFields.querySelectorAll('.objective-input')].map(input => input.value.trim());
  const restrictions = [...constraintList.querySelectorAll('.constraint-row')];
  const sentido = document.querySelector('input[name="optimization"]:checked')?.value === 'min' ? 'minimización' : 'maximización';
  document.getElementById('solution-variables').innerHTML = variables.map(nombre =>
    `<article class="metric-card direct-variable-card"><p class="metric-label">Variable de decisión · ${escapar(nombre)}</p><p class="metric-value">—</p><small>unidades</small></article>`
  ).join('');
  document.getElementById('direct-subtitle').textContent = `Solución óptima para el modelo de ${sentido}.`;
  document.getElementById('solution-z').textContent = '—';
  document.getElementById('z-qualifier').textContent = `${sentido === 'minimización' ? 'mínimo' : 'máximo'} por encontrar`;
  const terms = variables.map((nombre, index) => {
    const coefficient = objectiveValues[index] || '—';
    const negative = coefficient.startsWith('-');
    return `${index === 0 ? (negative ? '− ' : '') : negative ? '− ' : '+ '}${negative ? coefficient.slice(1) : coefficient}${nombre}`;
  });
  document.getElementById('objective-calculation').textContent = `Z = ${terms.join(' ')} = —`;
  document.getElementById('solution-status').textContent = 'Pendiente';
  document.getElementById('constraint-results').innerHTML = restrictions.map((_, index) =>
    `<tr><td><strong>R${index + 1}</strong></td><td>—</td><td>—</td><td>—</td><td><span class="pill resource-pill pending">Pendiente</span></td></tr>`
  ).join('') || '<tr><td colspan="5">Agrega restricciones para ver su evaluación.</td></tr>';
  document.getElementById('solution-reading').textContent = 'La lectura de restricciones vinculantes y recursos aparecerá al resolver el modelo.';
}

renderDirectoPendiente();

function renderSensibilidad(datos) {
  const notaEstado = document.getElementById('sensitivity-state-note');
  const sombra = document.getElementById('shadow-price-results');
  const reducidos = document.getElementById('reduced-cost-results');
  const rangosObjetivo = document.getElementById('objective-range-results');
  if (!datos || datos.estado !== 'disponible') {
    notaEstado.textContent = datos?.mensaje || '';
    notaEstado.hidden = !datos?.mensaje;
    sombra.innerHTML = '<tr><td colspan="4">Resuelve el modelo para calcular estos valores.</td></tr>';
    reducidos.innerHTML = '<tr><td colspan="4">Resuelve el modelo para calcular estos valores.</td></tr>';
    rangosObjetivo.innerHTML = '<tr><td colspan="4">Resuelve el modelo para calcular estos valores.</td></tr>';
    return;
  }
  notaEstado.hidden = true;
  const rangosRhs = new Map(datos.rangos_lados_derechos.map(item => [item.restriccion, item]));
  sombra.innerHTML = datos.precios_sombra.map(item => {
    const rango = rangosRhs.get(item.restriccion);
    const rangoValido = rango
      ? `${formatoNumero(rango.limite_inferior_actual)} ≤ RHS ≤ ${formatoNumero(rango.limite_superior_actual)}`
      : '—';
    return `<tr><td><strong>${escapar(item.restriccion)}</strong></td><td>${formatoNumero(rango?.lado_derecho_actual)}</td><td><span class="sensitivity-value-badge">${formatoNumero(item.valor)}</span></td><td>${rangoValido}</td></tr>`;
  }).join('');
  reducidos.innerHTML = datos.costos_reducidos.map(item => {
    const valorOptimo = ultimoResultado?.variables?.[item.variable] ?? '—';
    return `<tr><td><strong>${escapar(item.variable)}</strong></td><td>${formatoNumero(valorOptimo)}</td><td>${formatoNumero(item.valor)}</td><td>${escapar(item.estado)}</td></tr>`;
  }).join('');
  rangosObjetivo.innerHTML = datos.rangos_coeficientes_objetivo.map(item => `<tr><td><strong>${escapar(item.variable)}</strong></td><td>${formatoNumero(item.coeficiente_actual ?? '—')}</td><td>${formatoNumero(item.limite_inferior)}</td><td>${formatoNumero(item.limite_superior)}</td></tr>`).join('');
}

function renderGrafico(grafico) {
  const canvas = document.getElementById('graph-canvas');
  const message = document.getElementById('graph-message');
  const legend = document.getElementById('graph-legend');
  const insight = document.getElementById('graph-insight');
  const scope = document.getElementById('graph-scope');
  const candidatesCard = document.getElementById('graph-candidates');
  const candidateResults = document.getElementById('graph-candidate-results');
  const candidateNote = document.getElementById('graph-candidate-note');
  canvas.replaceChildren();
  legend.replaceChildren();
  insight.replaceChildren();
  insight.hidden = true;
  candidatesCard.hidden = true;
  candidateResults.replaceChildren();
  if (!grafico || !['optimo', 'no_acotado'].includes(grafico.estado)) {
    message.textContent = grafico?.mensaje || 'Resuelve un problema de dos variables para generar la región factible.';
    scope.textContent = '2 variables · restricciones';
    return;
  }
  message.textContent = grafico.estado === 'no_acotado'
    ? 'La región factible se extiende en la dirección que mejora el objetivo.'
    : 'La intersección de las restricciones define las alternativas posibles.';
  scope.textContent = `${grafico.variables.length} variables · ${grafico.restricciones.length} restricciones`;
  const W = 640, H = 400, left = 48, right = 20, top = 18, bottom = 42;
  const parse = value => String(value).includes('/') ? String(value).split('/').map(Number).reduce((a, b) => a / b) : Number(value);
  const [xmax, ymax] = [parse(grafico.x_max), parse(grafico.y_max)];
  const plotW = W - left - right, plotH = H - top - bottom;
  const px = x => left + parse(x) / xmax * plotW;
  const py = y => top + plotH - parse(y) / ymax * plotH;
  const tickText = value => String(Number(value.toFixed(3)));
  const polygon = (grafico.region || []).map(p => `${px(p[0])},${py(p[1])}`).join(' ');
  const regionCenter = (grafico.region || []).length
    ? [grafico.region.reduce((sum, p) => sum + parse(p[0]), 0) / grafico.region.length,
      grafico.region.reduce((sum, p) => sum + parse(p[1]), 0) / grafico.region.length]
    : null;
  const regionLabel = regionCenter
    ? `<text x="${px(regionCenter[0])}" y="${py(regionCenter[1])}" class="feasible-label" text-anchor="middle">REGIÓN FACTIBLE</text>`
    : '';
  const grid = Array.from({length: 6}, (_, i) => {
    const gx = left + i * plotW / 5, gy = top + i * plotH / 5;
    const tickX = tickText(xmax * i / 5), tickY = tickText(ymax * (5 - i) / 5);
    return `<line x1="${gx}" y1="${top}" x2="${gx}" y2="${top + plotH}" class="graph-grid"/><line x1="${left}" y1="${gy}" x2="${left + plotW}" y2="${gy}" class="graph-grid"/><text x="${gx}" y="${H - 12}" class="graph-tick" text-anchor="middle">${escapar(tickX)}</text><text x="${left - 9}" y="${gy + 3}" class="graph-tick" text-anchor="end">${escapar(tickY)}</text>`;
  }).join('');
  const colors = ['#7c3aed', '#0284c7', '#db2777', '#ea580c', '#059669'];
  const interseccionesMarco = restriction => {
    if (!restriction.coeficientes_recta) return restriction.puntos.map(point => [parse(point[0]), parse(point[1])]);
    const [a, b, c] = restriction.coeficientes_recta.map(parse), candidatos = [], epsilon = 1e-8;
    if (b !== 0) {
      candidatos.push([0, c / b], [xmax, (c - a * xmax) / b]);
    }
    if (a !== 0) {
      candidatos.push([c / a, 0], [(c - b * ymax) / a, ymax]);
    }
    const dentro = ([x, y]) => Number.isFinite(x) && Number.isFinite(y)
      && x >= -epsilon && x <= xmax + epsilon && y >= -epsilon && y <= ymax + epsilon;
    const visibles = candidatos.filter(dentro).map(([x, y]) => [
      Math.max(0, Math.min(xmax, x)), Math.max(0, Math.min(ymax, y)),
    ]);
    const unicos = visibles.filter((point, index) => visibles.findIndex(other =>
      Math.abs(point[0] - other[0]) < epsilon && Math.abs(point[1] - other[1]) < epsilon) === index);
    if (unicos.length < 2) return unicos;
    let extremos = [unicos[0], unicos[1]], distanciaMaxima = -1;
    unicos.forEach((point, i) => unicos.slice(i + 1).forEach(other => {
      const distancia = (point[0] - other[0]) ** 2 + (point[1] - other[1]) ** 2;
      if (distancia > distanciaMaxima) { distanciaMaxima = distancia; extremos = [point, other]; }
    }));
    return extremos;
  };
  const lines = grafico.restricciones.map((r, i) => {
    const color = colors[i % colors.length];
    const extremos = interseccionesMarco(r);
    if (extremos.length < 2) return '';
    const medioX = (extremos[0][0] + extremos[1][0]) / 2;
    const medioY = (extremos[0][1] + extremos[1][1]) / 2;
    return `<line class="constraint-line" x1="${px(extremos[0][0])}" y1="${py(extremos[0][1])}" x2="${px(extremos[1][0])}" y2="${py(extremos[1][1])}" stroke="${color}" stroke-width="2" stroke-linecap="round"><title>${escapar(r.ecuacion || `${r.nombre}: frontera de restricción`)}</title></line><text x="${px(medioX) + 5}" y="${py(medioY) - 6}" fill="${color}" class="graph-label">${escapar(r.nombre)}</text>`;
  }).join('');
  const vertexPoints = (grafico.vertices_evaluados || []).map((evaluation, index) => {
    const [x, y] = evaluation.punto;
    const isOptimal = grafico.estado === 'optimo' && evaluation.z === grafico.z;
    const label = `V${index + 1} (${formatoNumero(x)}, ${formatoNumero(y)}) · Z = ${formatoNumero(evaluation.z)}`;
    return `<circle cx="${px(x)}" cy="${py(y)}" r="${isOptimal ? 6 : 4.5}" class="graph-vertex-point${isOptimal ? ' graph-vertex-point-optimal' : ''}"><title>${isOptimal ? 'Óptimo · ' : ''}${escapar(label)}</title></circle>`;
  }).join('');
  let objectiveLine = '';
  if (grafico.optimo && grafico.objetivo?.length === 2) {
    const [a, b] = grafico.objetivo.map(parse), z = parse(grafico.z), intersections = [];
    if (b !== 0) intersections.push([0, z / b], [xmax, (z - a * xmax) / b]);
    if (a !== 0) intersections.push([z / a, 0], [(z - b * ymax) / a, ymax]);
    const visible = intersections.filter(([x, y]) => x >= 0 && x <= xmax && y >= 0 && y <= ymax);
    const unique = visible.filter((point, i) => visible.findIndex(other => Math.abs(other[0] - point[0]) < 1e-8 && Math.abs(other[1] - point[1]) < 1e-8) === i);
    if (unique.length >= 2) objectiveLine = `<line x1="${px(unique[0][0])}" y1="${py(unique[0][1])}" x2="${px(unique[1][0])}" y2="${py(unique[1][1])}" class="objective-contour"/>`;
  }
  let optimum = '';
  if (grafico.optimo) {
    const ox = px(grafico.optimo[0]), oy = py(grafico.optimo[1]);
    const labelX = ox > left + plotW * .62 ? ox - 145 : ox + 12;
    const labelY = Math.max(top + 8, Math.min(oy - 39, top + plotH - 54));
    optimum = `<circle cx="${ox}" cy="${oy}" r="7" class="graph-optimum"><title>Óptimo (${formatoNumero(grafico.optimo[0])}, ${formatoNumero(grafico.optimo[1])})</title></circle><g class="graph-optimum-label"><rect x="${labelX}" y="${labelY}" width="136" height="43" rx="8"/><text x="${labelX + 9}" y="${labelY + 17}">Óptimo (${formatoNumero(grafico.optimo[0])}, ${formatoNumero(grafico.optimo[1])})</text><text x="${labelX + 9}" y="${labelY + 33}">Z = ${formatoNumero(grafico.z)}</text></g>`;
  }
  canvas.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Región factible, restricciones, vértices y solución óptima">${grid}<polygon points="${polygon}" class="feasible-region"/>${regionLabel}${lines}${objectiveLine}<line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" class="graph-axis"/><line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" class="graph-axis"/>${vertexPoints}${optimum}<text x="${left + plotW - 5}" y="${top + plotH - 9}" class="graph-axis-label" text-anchor="end">${escapar(grafico.variables[0])}</text><text x="8" y="${top + 8}" class="graph-axis-label">${escapar(grafico.variables[1])}</text></svg>`;

  const item = (className, label, color = '') => {
    const entry = document.createElement('span'); entry.className = 'graph-legend-item';
    const swatch = document.createElement('i'); if (color) swatch.style.setProperty('--legend-color', color);
    swatch.className = className; const text = document.createElement('span'); text.textContent = label;
    entry.append(swatch, text); legend.append(entry);
  };
  item('legend-feasible', 'Región factible');
  grafico.restricciones.forEach((restriction, index) =>
    item('legend-line', `${restriction.nombre}: ${restriction.ecuacion || 'frontera'}`, colors[index % colors.length]));
  if (grafico.vertices_evaluados?.length) item('legend-vertex', 'Vértices evaluados');
  if (grafico.optimo) item('legend-objective', 'Objetivo en el óptimo');

  if (grafico.estado === 'optimo') {
    const active = grafico.restricciones_activas_optimo || [];
    const conclusion = document.createElement('strong');
    conclusion.textContent = active.length
      ? `El óptimo está en la intersección de ${active.join(' y ')}.`
      : 'El óptimo está en un vértice de la región factible.';
    const explanation = document.createElement('span');
    explanation.textContent = `La recta Z = ${formatoNumero(grafico.z)} ${grafico.sentido === 'minimizar' ? 'alcanza el primer' : 'alcanza el último'} punto de contacto con la región factible.`;
    insight.append(conclusion, explanation);
    insight.hidden = false;
  } else {
    const conclusion = document.createElement('strong'); conclusion.textContent = 'No existe un óptimo finito.';
    const explanation = document.createElement('span'); explanation.textContent = 'La región factible continúa en una dirección que permite mejorar el objetivo.';
    insight.append(conclusion, explanation);
    insight.hidden = false;
  }

  const evaluaciones = grafico.vertices_evaluados || [];
  if (evaluaciones.length) {
    candidatesCard.hidden = false;
    document.getElementById('graph-variable-x').textContent = grafico.variables[0];
    document.getElementById('graph-variable-y').textContent = grafico.variables[1];
    candidateNote.textContent = grafico.estado === 'optimo'
      ? `${evaluaciones.length} puntos factibles · comparación de Z`
      : `${evaluaciones.length} vértices visibles · no hay óptimo finito`;
    evaluaciones.forEach((evaluation, index) => {
      const row = document.createElement('tr');
      const isOptimal = grafico.estado === 'optimo' && evaluation.z === grafico.z;
      if (isOptimal) row.className = 'graph-optimal-row';
      const values = [
        `V${index + 1}`,
        formatoNumero(evaluation.punto[0]),
        formatoNumero(evaluation.punto[1]),
        formatoNumero(evaluation.z),
        isOptimal ? 'Óptimo' : grafico.estado === 'no_acotado' ? 'Factible; Z puede seguir mejorando' : 'Factible',
      ];
      values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
      candidateResults.append(row);
    });
  }
}

document.getElementById('toggle-decimals').addEventListener('click', () => {
  mostrarDecimal = !mostrarDecimal;
  document.getElementById('toggle-decimals').textContent = mostrarDecimal ? 'Ver fracciones exactas' : 'Ver decimales';
  renderResultado(ultimoResultado);
  renderGrafico(ultimoGrafico);
  renderStepByStep(ultimoPaso);
  renderSensibilidad(ultimaSensibilidad);
});

const botonExportarPasos = document.getElementById('export-step-pdf');
botonExportarPasos.addEventListener('click', () => {
  if (botonExportarPasos.disabled) return;
  const ventanaPdf = window.open('', '_blank', 'width=1200,height=850');
  if (!ventanaPdf) {
    showMessage('Permite las ventanas emergentes para exportar el paso a paso a PDF.');
    return;
  }
  const estilos = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .map(link => `<link rel="stylesheet" href="${link.href}">`).join('');
  const panelPasos = document.getElementById('panel-steps').cloneNode(true);
  panelPasos.removeAttribute('hidden');
  panelPasos.querySelector('.iteration-navigation')?.remove();
  panelPasos.querySelectorAll('button').forEach(button => button.remove());
  panelPasos.querySelectorAll('.step-iteration').forEach(iteration => iteration.removeAttribute('hidden'));
  panelPasos.querySelectorAll('details').forEach(details => { details.open = true; });
  panelPasos.querySelector('.step-print-title').textContent = 'Procedimiento de solución';
  ventanaPdf.document.open();
  ventanaPdf.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>paso-a-paso-programacion-lineal</title>${estilos}<style>
    @page{size:A4 landscape;margin:12mm}
    *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;box-sizing:border-box}
    body{margin:0;background:#fff;color:#241b35;font-family:Inter,Arial,sans-serif}
    .step-print-document{width:100%;max-width:1200px;margin:0 auto}
    .step-print-title{display:block!important;margin:0 0 12px;padding:0;color:#34234c;font-size:21px;font-weight:800}
    .tab-panel{display:block!important}
    .data-card{border:1px solid #eee5f6;border-radius:13px;box-shadow:none;overflow:visible}
    .data-card-header{padding:13px 16px;background:#fff;border-bottom:1px solid #f0eaf5}
    .data-card-header h3{font-size:14px}
    .step-tools{display:flex;gap:12px;align-items:center}
    .step-iteration{break-inside:avoid-page;padding:13px 16px;border-bottom:1px solid #f0eaf5}
    .step-callout{break-inside:avoid;background:#f8f4ff;border:1px solid #eee3ff;border-radius:10px;color:#634a82;padding:11px 14px;margin-bottom:10px}
    .pivot-location{background:#fef3c7!important;color:#713f12!important;border-radius:7px;padding:8px 10px}
    .table-wrap{overflow:visible!important}
    #step-iterations{max-height:none;overflow:visible;padding-right:0}
    table{width:100%;border-collapse:collapse;table-layout:auto;white-space:nowrap}
    .matrix-table th{background:#fcfaff;color:#90839d;padding:8px 9px;font-size:9px;text-align:center}
    .matrix-table td{padding:8px 9px;font-size:10px;text-align:center;border-top:1px solid #f2edf6}
    .matrix-table td:first-child,.matrix-table th:first-child{text-align:left}
    .matrix-table th.pivot-column{background:#fef08a!important;color:#713f12!important;box-shadow:inset 0 -3px #f59e0b}
    .matrix-table tr.pivot-row td{background:#fff7cc!important}
    .matrix-table td.pivot-column-cell{background:#fef3c7!important}
    .matrix-table td.pivot-cell{background:#f59e0b!important;color:#451a03!important;font-weight:800;box-shadow:inset 0 0 0 2px #b45309}
    .standard-form{break-inside:avoid}
    @media screen{body{padding:24px;background:#f8f4ff}.step-print-document{box-shadow:0 12px 30px #42245e12;background:white;border-radius:14px}}
  </style></head><body><main class="step-print-document">${panelPasos.outerHTML}</main></body></html>`);
  ventanaPdf.document.close();
  ventanaPdf.addEventListener('load', () => {
    ventanaPdf.focus();
    ventanaPdf.print();
  }, { once: true });
});
function crearPayloadDesdeFormulario() {
  const variableNames = [...objectiveFields.querySelectorAll('.variable-label')].map(label => label.textContent);
  const objectiveValues = [...objectiveFields.querySelectorAll('.objective-input')].map(input => input.value.trim());
  const rows = [...constraintList.querySelectorAll('.constraint-row')];
  const sentido = document.querySelector('input[name="optimization"]:checked').value === 'max' ? 'maximizar' : 'minimizar';
  const metodo = document.querySelector('input[name="method"]:checked').value === 'revised' ? 'simplex_revisado' : 'gran_m';
  return {
    metodo,
    variables: variableNames.map(nombre => ({ nombre, no_negativa: true })),
    funcion_objetivo: { sentido, coeficientes: objectiveValues },
    restricciones: rows.map(row => {
      const inputs = [...row.querySelectorAll('input[type="number"]')];
      const operador = row.querySelector('select').value;
      return {
        coeficientes: inputs.slice(0, variableNames.length).map(input => input.value.trim()),
        operador: { '≤': '<=', '≥': '>=' }[operador] || operador,
        lado_derecho: inputs[variableNames.length].value.trim()
      };
    })
  };
}

document.getElementById('save-problem').addEventListener('click', () => {
  const problema = crearPayloadDesdeFormulario();
  const numeros = [...problema.funcion_objetivo.coeficientes,
    ...problema.restricciones.flatMap(r => [...r.coeficientes, r.lado_derecho])];
  if (!problema.variables.length || numeros.some(valor => valor === '' || !Number.isFinite(Number(valor)))) {
    showMessage('Completa el modelo con valores numéricos antes de guardarlo.');
    return;
  }
  const archivo = { formato: 'programacion-lineal', version: 1, ...problema };
  const url = URL.createObjectURL(new Blob([JSON.stringify(archivo, null, 2)], { type: 'application/json' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'problema_lineal.json';
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMessage('Problema guardado en archivo JSON.', true);
});

document.getElementById('load-problem').addEventListener('click', () => document.getElementById('problem-file').click());
document.getElementById('problem-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    const data = imported.problem || imported;
    if (!Array.isArray(data.variables) || !data.variables.length || !data.funcion_objetivo ||
        !Array.isArray(data.funcion_objetivo.coeficientes) ||
        data.funcion_objetivo.coeficientes.length !== data.variables.length ||
        !Array.isArray(data.restricciones)) throw new Error('El archivo no tiene la estructura esperada.');
    if (data.formato && data.formato !== 'programacion-lineal') throw new Error('El archivo no corresponde a un problema de programación lineal.');
    const nombres = data.variables.map(v => String(v.nombre || '').trim());
    if (nombres.some(nombre => !nombre) || new Set(nombres).size !== nombres.length) throw new Error('Las variables deben tener nombres únicos.');
    const valores = [...data.funcion_objetivo.coeficientes,
      ...data.restricciones.flatMap(r => [...(r.coeficientes || []), r.lado_derecho])];
    if (valores.some(valor => valor === null || valor === '' || !Number.isFinite(Number(valor)))) throw new Error('El archivo contiene coeficientes vacíos o no numéricos.');
    if (data.funcion_objetivo.sentido !== 'maximizar' && data.funcion_objetivo.sentido !== 'minimizar') throw new Error('El tipo de optimización no es válido.');
    for (const restriccion of data.restricciones) {
      if (!Array.isArray(restriccion.coeficientes) || restriccion.coeficientes.length !== data.variables.length || !['<=', '>=', '='].includes(restriccion.operador)) throw new Error('Una restricción tiene dimensiones u operador inválido.');
    }

    objectiveFields.replaceChildren();
    const zLabel = document.createElement('span'); zLabel.className = 'z-label'; zLabel.textContent = 'Z =';
    objectiveFields.append(zLabel);
    data.variables.forEach((variable, index) => {
      if (index) { const plus = document.createElement('span'); plus.className = 'operator-plus'; plus.textContent = '+'; objectiveFields.append(plus); }
      const input = document.createElement('input'); input.className = 'field objective-input'; input.type = 'number'; input.value = data.funcion_objetivo.coeficientes[index]; input.setAttribute('aria-label', `Coeficiente de ${nombres[index]}`);
      const label = document.createElement('span'); label.className = 'variable-label'; label.textContent = nombres[index];
      objectiveFields.append(input, label);
    });
    constraintList.replaceChildren();
    data.restricciones.forEach((restriction, index) => {
      const row = document.createElement('div'); row.className = 'constraint-row';
      restriction.coeficientes.forEach((coefficient, j) => {
        const input = document.createElement('input'); input.className = 'field'; input.type = 'number'; input.value = coefficient; input.placeholder = '0'; input.setAttribute('aria-label', `Coeficiente de ${nombres[j]} en restricción ${index + 1}`); row.append(input);
      });
      const operator = document.createElement('select'); operator.setAttribute('aria-label', `Operador de restricción ${index + 1}`);
      [['<=', '≤'], ['>=', '≥'], ['=', '=']].forEach(([value, label]) => { const option = document.createElement('option'); option.value = value; option.textContent = label; operator.append(option); });
      operator.value = restriction.operador;
      row.append(operator);
      const rhs = document.createElement('input'); rhs.className = 'field'; rhs.type = 'number'; rhs.value = restriction.lado_derecho; rhs.placeholder = '0'; rhs.setAttribute('aria-label', `Lado derecho de restricción ${index + 1}`); row.append(rhs);
      const remove = document.createElement('button'); remove.className = 'delete-row'; remove.type = 'button'; remove.textContent = '⌫'; remove.title = 'Eliminar fila'; remove.setAttribute('aria-label', `Eliminar restricción ${index + 1}`); row.append(remove);
      constraintList.append(row);
    });
    document.querySelector(`input[name="optimization"][value="${data.funcion_objetivo.sentido === 'maximizar' ? 'max' : 'min'}"]`).checked = true;
    const methodValue = data.metodo === 'simplex_revisado' ? 'revised' : 'bigm';
    document.querySelector(`input[name="method"][value="${methodValue}"]`).checked = true;
    syncConstraintColumns();
    updateSimplexTable();
    ultimoResultado = ultimoModelo = ultimoGrafico = ultimoPaso = ultimaSensibilidad = null;
    renderGrafico(null); renderSensibilidad(null); renderStepByStep(null);
    document.getElementById('solution-status').textContent = 'Pendiente';
    document.getElementById('direct-subtitle').textContent = 'Resuelve el modelo para ver la solución óptima.';
    document.getElementById('objective-calculation').textContent = 'La evaluación de Z aparecerá aquí.';
    document.getElementById('solution-reading').textContent = 'Al resolver el modelo aparecerá aquí una interpretación de los recursos.';
    document.getElementById('z-qualifier').textContent = '—';
    document.getElementById('solution-variables').innerHTML = '<p class="metric-value">—</p>';
    document.getElementById('solution-z').textContent = '—';
    document.getElementById('constraint-results').innerHTML = '<tr><td colspan="5">Resuelve el problema para ver los resultados.</td></tr>';
    renderDirectoPendiente();
    showMessage(`Problema cargado desde ${file.name}.`, true);
  } catch (error) {
    showMessage(`No se pudo cargar el archivo: ${error.message}`);
  } finally {
    event.target.value = '';
  }
});

let modeloGeminiPendiente = null;
const aiImageInput = document.getElementById('ai-problem-image');
const aiStatus = document.getElementById('ai-import-status');
const aiPreview = document.getElementById('ai-model-preview');

aiImageInput.addEventListener('change', () => {
  document.getElementById('ai-image-name').textContent = aiImageInput.files[0]?.name || 'Sin imagen';
});

function mostrarEstadoIA(mensaje, error = false) {
  aiStatus.textContent = mensaje;
  aiStatus.classList.toggle('is-error', error);
  aiStatus.hidden = !mensaje;
}

document.getElementById('ai-interpret').addEventListener('click', async event => {
  const button = event.currentTarget;
  const texto = document.getElementById('ai-problem-text').value.trim();
  const file = aiImageInput.files[0];
  if (!texto && !file) return mostrarEstadoIA('Escribe el enunciado o adjunta una foto.', true);
  if (file && file.size > 8 * 1024 * 1024) return mostrarEstadoIA('La imagen debe pesar menos de 8 MB.', true);
  button.disabled = true;
  button.textContent = 'Interpretando…';
  aiPreview.hidden = true;
  mostrarEstadoIA('Gemini está leyendo el ejercicio…');
  try {
    let imagen;
    if (file) imagen = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.readAsDataURL(file);
    });
    const response = await fetch('/api/interpretar-problema', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto, ...(imagen ? { imagen, tipo_imagen: file.type } : {}) })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'No se pudo interpretar el ejercicio.');
    modeloGeminiPendiente = result.modelo;
    const variables = result.modelo.variables.map(variable => variable.nombre);
    const sentido = result.modelo.funcion_objetivo.sentido === 'maximizar' ? 'Maximizar' : 'Minimizar';
    const objetivo = result.modelo.funcion_objetivo.coeficientes.map((coef, i) => `${coef} ${variables[i]}`).join(' + ');
    const ecuaciones = result.modelo.restricciones.map((row, i) => `R${i + 1}: ${row.coeficientes.map((coef, j) => `${coef} ${variables[j]}`).join(' + ')} ${row.operador} ${row.lado_derecho}`);
    const content = document.getElementById('ai-preview-content');
    content.replaceChildren();
    const objective = document.createElement('p'); objective.textContent = `${sentido} Z = ${objetivo}`; content.append(objective);
    ecuaciones.forEach(line => { const p = document.createElement('p'); p.textContent = line; content.append(p); });
    const notes = document.getElementById('ai-preview-notes'); notes.replaceChildren();
    [...(result.advertencias || []).map(value => `Revisar: ${value}`), ...(result.supuestos || []).map(value => `Supuesto: ${value}`)].forEach(value => {
      const p = document.createElement('p'); p.textContent = value; notes.append(p);
    });
    aiPreview.hidden = false;
    mostrarEstadoIA('Modelo extraído. Confirma los coeficientes y restricciones antes de cargarlo.');
  } catch (error) {
    mostrarEstadoIA(error.message || 'No fue posible conectar con Gemini.', true);
  } finally {
    button.disabled = false;
    button.textContent = 'Interpretar ejercicio';
  }
});

document.getElementById('ai-apply-model').addEventListener('click', () => {
  const data = modeloGeminiPendiente;
  if (!data) return;
  const objectiveFields = document.getElementById('objective-fields');
  objectiveFields.replaceChildren();
  const z = document.createElement('span'); z.className = 'z-label'; z.textContent = 'Z ='; objectiveFields.append(z);
  data.variables.forEach((variable, index) => {
    if (index) { const plus = document.createElement('span'); plus.className = 'operator-plus'; plus.textContent = '+'; objectiveFields.append(plus); }
    const input = document.createElement('input'); input.className = 'field objective-input'; input.type = 'number'; input.step = 'any'; input.value = data.funcion_objetivo.coeficientes[index]; input.setAttribute('aria-label', `Coeficiente de ${variable.nombre}`);
    const label = document.createElement('span'); label.className = 'variable-label'; label.textContent = variable.nombre;
    objectiveFields.append(input, label);
  });
  const list = document.getElementById('constraint-list'); list.replaceChildren();
  data.restricciones.forEach((restriction, index) => {
    const row = document.createElement('div'); row.className = 'constraint-row';
    restriction.coeficientes.forEach((coefficient, j) => {
      const input = document.createElement('input'); input.className = 'field'; input.type = 'number'; input.step = 'any'; input.value = coefficient; input.placeholder = '0'; input.setAttribute('aria-label', `Coeficiente de ${data.variables[j].nombre} en restricción ${index + 1}`); row.append(input);
    });
    const operator = document.createElement('select');
    [['<=', '≤'], ['>=', '≥'], ['=', '=']].forEach(([value, label]) => { const option = document.createElement('option'); option.value = value; option.textContent = label; operator.append(option); });
    operator.value = restriction.operador; row.append(operator);
    const rhs = document.createElement('input'); rhs.className = 'field'; rhs.type = 'number'; rhs.step = 'any'; rhs.value = restriction.lado_derecho; rhs.placeholder = '0'; row.append(rhs);
    const remove = document.createElement('button'); remove.className = 'delete-row'; remove.type = 'button'; remove.textContent = '⌫'; remove.title = 'Eliminar fila'; remove.setAttribute('aria-label', `Eliminar restricción ${index + 1}`); row.append(remove);
    list.append(row);
  });
  document.querySelector(`input[name="optimization"][value="${data.funcion_objetivo.sentido === 'maximizar' ? 'max' : 'min'}"]`).checked = true;
  if (typeof syncConstraintColumns === 'function') syncConstraintColumns();
  if (typeof updateSimplexTable === 'function') updateSimplexTable();
  ultimoResultado = ultimoModelo = ultimoGrafico = ultimoPaso = ultimaSensibilidad = null;
  renderGrafico(null); renderSensibilidad(null); renderStepByStep(null);
  document.getElementById('solution-status').textContent = 'Pendiente';
  document.getElementById('direct-subtitle').textContent = 'Resuelve el modelo para ver la solución óptima.';
  aiPreview.hidden = true;
  mostrarEstadoIA('Modelo cargado. Puedes editarlo en el formulario y resolverlo.');
  document.getElementById('objective-heading').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

    function agregarTablaDeCalculo(contenedor, titulo, encabezados, filas, explicacion = '', indiceResaltado = -1) {
      const section = document.createElement('div');
      section.className = 'operation-section';
      const heading = document.createElement('h4'); heading.textContent = titulo; section.append(heading);
      if (explicacion) {
        const note = document.createElement('p'); note.className = 'calculation-explanation'; note.textContent = explicacion;
        section.append(note);
      }
      const wrap = document.createElement('div'); wrap.className = 'table-wrap';
      const table = document.createElement('table'); table.className = 'matrix-table learning-table';
      const thead = document.createElement('thead'), header = document.createElement('tr');
      encabezados.forEach(text => { const th = document.createElement('th'); th.textContent = text; header.append(th); });
      thead.append(header);
      const tbody = document.createElement('tbody');
      filas.forEach((row, rowIndex) => {
        const tr = document.createElement('tr');
        if (rowIndex === indiceResaltado) tr.classList.add('decision-row');
        row.forEach(value => { const td = document.createElement('td'); td.textContent = formatoTexto(value); tr.append(td); });
        tbody.append(tr);
      });
      table.append(thead, tbody); wrap.append(table);
      const details = document.createElement('details'); details.className = 'calculation-details';
      const summary = document.createElement('summary'); summary.textContent = 'Ver matriz y cálculos';
      details.append(summary, wrap); section.append(details); contenedor.append(section);
    }

    function prepararNavegacionIteraciones(container) {
      const steps = [...container.querySelectorAll('.step-iteration')];
      container.querySelector('.iteration-navigation')?.remove();
      if (!steps.length) return;
      indicePasoActual = Math.min(indicePasoActual, steps.length - 1);
      const navigation = document.createElement('nav'); navigation.className = 'iteration-navigation';
      navigation.setAttribute('aria-label', 'Navegación entre iteraciones');
      navigation.innerHTML = '<button type="button" class="soft-button" data-step-action="prev">← Anterior</button><span class="iteration-progress"></span><button type="button" class="soft-button" data-step-action="next">Siguiente →</button>';
      navigation.addEventListener('click', event => {
        const action = event.target.closest('[data-step-action]')?.dataset.stepAction;
        if (!action) return;
        indicePasoActual = Math.max(0, Math.min(steps.length - 1, indicePasoActual + (action === 'next' ? 1 : -1)));
        actualizar();
      });
      const progress = document.createElement('div'); progress.className = 'iteration-progress-track';
      const fill = document.createElement('span'); progress.append(fill); navigation.append(progress);
      function actualizar() {
        steps.forEach((step, index) => { step.hidden = index !== indicePasoActual; });
        navigation.querySelector('[data-step-action="prev"]').disabled = indicePasoActual === 0;
        navigation.querySelector('[data-step-action="next"]').disabled = indicePasoActual === steps.length - 1;
        navigation.querySelector('.iteration-progress').textContent = `Iteración ${indicePasoActual + 1} de ${steps.length}`;
        fill.style.width = `${((indicePasoActual + 1) / steps.length) * 100}%`;
      }
      container.prepend(navigation);
      actualizar();
    }

    function renderSimplexRevisado(stepData) {
      const container = document.getElementById('step-iterations');
      if (stepData.mensaje_final) {
        const finalState = document.createElement('div');
        finalState.className = `step-callout revised-final-state ${stepData.estado_final || ''}`;
        finalState.textContent = stepData.mensaje_final;
        container.append(finalState);
      }
      stepData.iteraciones.forEach(iteration => {
        const block = document.createElement('section'); block.className = 'step-iteration revised-iteration';
        const callout = document.createElement('div'); callout.className = 'step-callout';
        const title = document.createElement('p'); title.className = 'step-justification';
        title.textContent = `${iteration.fase} · Iteración ${iteration.numero}`;
        const explanation = document.createElement('p'); explanation.className = 'step-detail';
        explanation.textContent = formatoTexto(iteration.justificacion);
        callout.append(title, explanation);
        if (iteration.columna_entrante) {
          const pivot = document.createElement('p'); pivot.className = 'pivot-location';
          pivot.textContent = `Entra ${iteration.columna_entrante}; sale ${iteration.variable_saliente} (fila ${iteration.fila_saliente}). dᵢ de salida = ${formatoTexto(iteration.pivote_revisado)}.`;
          callout.append(pivot);
        }
        block.append(callout);

        const basisHeads = ['Restricción', ...iteration.base];
        const matrixRows = iteration.matriz_base.map((row, i) => [`R${i + 1}`, ...row]);
        agregarTablaDeCalculo(block, '1. Matriz de la base B', basisHeads, matrixRows,
          'B reúne las columnas de las variables que están actualmente en la base.');

        const inverseRows = iteration.inversa_base.map((row, i) => [`Fila ${i + 1}`, ...row]);
        agregarTablaDeCalculo(block, '2. Inversa de la base B⁻¹', ['Fila', ...iteration.base], inverseRows,
          'La inversa permite calcular la solución básica y los multiplicadores sin construir un tableau completo.');
        agregarTablaDeCalculo(block, '3. Solución básica xB = B⁻¹b', ['Variable básica', 'Valor'],
          iteration.solucion_basica.map(item => [item.variable, item.valor]),
          'Estos son los valores actuales de las variables básicas; las no básicas valen cero.');
        agregarTablaDeCalculo(block, '4. Multiplicadores simplex y = cBᵀB⁻¹', ['Restricción', 'Multiplicador'],
          iteration.multiplicadores.map((value, i) => [`y${i + 1}`, value]),
          'Se usan para calcular el valor marginal de cada columna y sus costos reducidos.');
        const indiceEntra = iteration.costos_reducidos.findIndex(item => item.variable === iteration.columna_entrante);
        agregarTablaDeCalculo(block, '5. Costos reducidos Cj − Zj', ['Variable', 'Cj − Zj', 'Situación'],
          iteration.costos_reducidos.map(item => [item.variable, item.valor,
            item.basica ? 'Básica' : item.variable === iteration.columna_entrante ? 'Entra' : item.mejora ? 'Puede mejorar' : 'No mejora']),
          iteration.columna_entrante ? `Entra ${iteration.columna_entrante}: su costo reducido permite mejorar el objetivo según el criterio de esta fase.` : 'No hay costos reducidos que permitan mejorar el objetivo; se alcanza el óptimo de esta fase.', indiceEntra);

        if (iteration.columna_entrante) {
          agregarTablaDeCalculo(block, `6. Dirección d = B⁻¹A${iteration.columna_entrante}`,
            ['Variable básica', 'Componente dᵢ'], iteration.direccion.map((value, i) => [iteration.base[i], value]),
            `d = B⁻¹A${iteration.columna_entrante} indica cuánto cambia cada variable básica cuando aumenta la variable entrante.`);
          const indiceSale = iteration.razones.findIndex(item => item.variable_basica === iteration.variable_saliente);
          agregarTablaDeCalculo(block, '7. Prueba de la razón mínima',
            ['Fila', 'Variable básica', 'xB', 'dᵢ', 'xB ÷ dᵢ', 'Decisión'],
            iteration.razones.map(item => [item.fila, item.variable_basica, item.valor_basico,
              item.direccion, item.razon, !item.valida ? 'Se ignora: dᵢ ≤ 0'
                : item.variable_basica === iteration.variable_saliente ? 'Mínima: sale de la base' : 'Válida']),
            'Solo se consideran componentes dᵢ positivas. La menor razón xB ÷ dᵢ determina la variable que sale.', indiceSale);
          if (iteration.actualizacion_base) {
            const update = document.createElement('div'); update.className = 'operation-section';
            const heading = document.createElement('h4'); heading.textContent = '8. Actualizar la base'; update.append(heading);
            const rule = document.createElement('p'); rule.className = 'basis-update-rule'; rule.textContent = iteration.actualizacion_base.regla; update.append(rule);
            const nextRows = iteration.actualizacion_base.matriz_base_nueva.map((row, i) => [`R${i + 1}`, ...row]);
            agregarTablaDeCalculo(update, `Matriz B nueva · base ${iteration.actualizacion_base.base_nueva.join(', ')}`,
              ['Restricción', ...iteration.actualizacion_base.base_nueva], nextRows,
              'Se reemplaza en la base la variable saliente por la variable entrante.');
            block.append(update);
          }
        }
        container.append(block);
      });
      prepararNavegacionIteraciones(container);
    }

    function renderStepByStep(stepData) {
      const container = document.getElementById('step-iterations');
      botonExportarPasos.disabled = !stepData || !Array.isArray(stepData.iteraciones) || stepData.iteraciones.length === 0;
      container.innerHTML = '';
      const standardBlock = document.getElementById('standard-form-block');
      const standardContent = document.getElementById('standard-form-content');
      standardContent.textContent = formatoTexto(stepData?.forma_estandar || '');
      standardBlock.hidden = !stepData?.forma_estandar;
      if (!stepData || !Array.isArray(stepData.columnas) || !Array.isArray(stepData.iteraciones)) {
        container.innerHTML = '<p class="step-empty">El servidor no devolvió iteraciones para este método.</p>';
        standardBlock.hidden = true;
        return;
      }
      if (stepData.iteraciones.length === 0) {
        container.innerHTML = `<p class="step-empty">${escapar(stepData.mensaje || 'No hay tableau para mostrar en este método.')}</p>`;
        return;
      }
      document.getElementById('table-method-label').textContent = stepData.metodo === 'simplex_revisado' ? 'Método Simplex Revisado' : 'Método Gran M';
      if (stepData.metodo === 'simplex_revisado') {
        renderSimplexRevisado(stepData);
        return;
      }
      if (stepData.metodo === 'gran_m') {
        const flowNote = document.createElement('p');
        flowNote.className = 'step-flow-note';
        flowNote.textContent = 'Gran M mantiene y actualiza un tableau: resalta la columna entrante, la fila saliente y el pivote. Expande cada cálculo para ver la operación y su interpretación.';
        container.append(flowNote);
      }
      stepData.iteraciones.forEach((iteration, index) => {
        const block = document.createElement('section');
        block.className = 'step-iteration';
        const reason = document.createElement('div');
        reason.className = 'step-callout';
        const number = document.createElement('span');
        number.className = 'step-index';
        number.textContent = `Iteración ${iteration.numero ?? index}`;
        const justification = document.createElement('p');
        justification.className = 'step-justification';
        justification.textContent = formatoTexto(iteration.justificacion || 'Iteración del método.');
        reason.append(number, justification);
        const ratio = document.createElement('p');
        ratio.className = 'step-detail';
        ratio.textContent = iteration.razones?.length
          ? `Razón mínima: sale ${iteration.fila_pivote}, porque tiene la menor razón válida.`
          : formatoTexto(`Prueba de la razón mínima: ${iteration.prueba_razon_minima || 'No disponible.'}`);
        const pivot = document.createElement('p');
        pivot.className = 'step-detail';
        pivot.textContent = formatoTexto(`Pivote: ${iteration.pivote || 'No disponible.'}`);
        reason.append(ratio, pivot);
        if (iteration.criterio_entrada) {
          const criterion = document.createElement('p');
          criterion.className = 'step-detail';
          criterion.textContent = formatoTexto(iteration.criterio_entrada);
          reason.append(criterion);
        }
        if (iteration.posicion_pivote) {
          const location = document.createElement('p');
          location.className = 'pivot-location';
          location.textContent = `Intersección resaltada: ${iteration.posicion_pivote.etiqueta} (${iteration.fila_pivote} sale). Esa celda es el pivote.`;
          reason.append(location);
        }
        block.append(reason);

        if (iteration.costos_reducidos?.length) {
          const reducedSection = document.createElement('div');
          reducedSection.className = 'operation-section';
          const reducedTitle = document.createElement('h4');
          reducedTitle.textContent = '1. Costos reducidos para elegir la variable entrante';
          reducedTitle.title = 'Un costo reducido favorable identifica una variable que puede entrar a la base.';
          reducedSection.append(reducedTitle);
          const reducedTable = document.createElement('table');
          reducedTable.className = 'matrix-table learning-table';
          reducedTable.innerHTML = '<thead><tr><th>Variable</th><th>Cj − Zj</th><th>Criterio</th></tr></thead>';
          const reducedBody = document.createElement('tbody');
          iteration.costos_reducidos.forEach(cost => {
            const tr = document.createElement('tr');
            if (cost.variable === iteration.columna_pivote) tr.classList.add('decision-row');
            const decision = cost.variable === iteration.columna_pivote ? 'Seleccionada'
              : cost.mejora ? 'Candidata: mejora Z' : 'No mejora Z';
            [cost.variable, formatoTexto(cost.valor), decision].forEach(value => {
              const td = document.createElement('td'); td.textContent = value; tr.append(td);
            });
            reducedBody.append(tr);
          });
          reducedTable.append(reducedBody);
          reducedSection.append(reducedTable);
          block.append(reducedSection);
        }

        const tableauHeading = document.createElement('h4');
        tableauHeading.className = 'step-tableau-heading';
        tableauHeading.textContent = iteration.columna_pivote
          ? 'Tableau actual, antes de aplicar el pivote'
          : 'Tableau final: criterio de optimalidad satisfecho';
        block.append(tableauHeading);
        const tableWrap = document.createElement('div');
        tableWrap.className = 'table-wrap';
        const table = document.createElement('table');
        table.className = 'matrix-table';
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        stepData.columnas.forEach(column => {
          const th = document.createElement('th');
          th.textContent = column;
          if (column === iteration.columna_pivote) {
            th.classList.add('pivot-column');
            th.title = `Columna entrante: ${column}`;
          }
          headerRow.append(th);
        });
        thead.append(headerRow);
        const tbody = document.createElement('tbody');
        (iteration.filas || []).forEach((row, rowIndex) => {
          const tr = document.createElement('tr');
          if (rowIndex === iteration.fila_pivote_indice) {
            tr.classList.add('pivot-row');
            tr.title = `Fila pivote: ${iteration.fila_pivote}`;
          }
          stepData.columnas.forEach(column => {
            const td = document.createElement('td');
            const value = row[column] ?? '';
            if (column === iteration.columna_pivote && rowIndex === iteration.fila_pivote_indice) {
              td.classList.add('pivot-cell');
              td.title = `Pivote en fila ${iteration.posicion_pivote.fila}, columna ${iteration.posicion_pivote.columna}: ${iteration.pivote}`;
            } else if (column === iteration.columna_pivote) {
              td.classList.add('pivot-column-cell');
            }
            if (column === 'Base' || column === 'Variables Básicas') {
              const strong = document.createElement('strong');
              strong.textContent = value;
              td.append(strong);
            } else {
              td.textContent = formatoTexto(value);
            }
            tr.append(td);
          });
          tbody.append(tr);
        });
        table.append(thead, tbody);
        tableWrap.append(table);
        block.append(tableWrap);

        if (iteration.razones?.length) {
          const ratioSection = document.createElement('div');
          ratioSection.className = 'operation-section';
          const ratioTitle = document.createElement('h4');
          ratioTitle.textContent = '2. Prueba de la razón mínima';
          ratioSection.append(ratioTitle);
          const ratioExplanation = document.createElement('p');
          ratioExplanation.className = 'calculation-explanation';
          ratioExplanation.textContent = 'En cada fila se divide el RHS entre el coeficiente positivo de la columna entrante. La menor razón válida indica la variable saliente.';
          ratioSection.append(ratioExplanation);
          const ratioTable = document.createElement('table');
          ratioTable.className = 'matrix-table learning-table';
          ratioTable.innerHTML = '<thead><tr><th>Fila</th><th>Base actual</th><th>RHS</th><th>Coef. entrante</th><th>RHS ÷ coef.</th><th>Decisión</th></tr></thead>';
          const ratioBody = document.createElement('tbody');
          iteration.razones.forEach(candidate => {
            const tr = document.createElement('tr');
            if (candidate.elegida) tr.classList.add('decision-row');
            const decision = !candidate.valida ? 'Se ignora: coeficiente ≤ 0'
              : candidate.elegida ? 'Mínima: sale de la base' : 'Válida';
            [candidate.fila, candidate.base, formatoTexto(candidate.rhs),
              formatoTexto(candidate.coeficiente), formatoTexto(candidate.razon), decision].forEach(value => {
              const td = document.createElement('td'); td.textContent = value; tr.append(td);
            });
            ratioBody.append(tr);
          });
          ratioTable.append(ratioBody);
          ratioSection.append(ratioTable);
          block.append(ratioSection);
        }

        if (iteration.operaciones?.length) {
          const operationsSection = document.createElement('details');
          operationsSection.className = 'operation-section matrix-operations';
          const operationsSummary = document.createElement('summary');
          operationsSummary.textContent = 'Ver operaciones de pivoteo e interpretación';
          operationsSection.append(operationsSummary);
          const operationsTitle = document.createElement('h4');
          operationsTitle.textContent = 'Operaciones para construir el siguiente tableau';
          operationsSection.append(operationsTitle);
          iteration.operaciones.forEach(operation => {
            const operationCard = document.createElement('article');
            operationCard.className = 'matrix-operation';
            const title = document.createElement('h5'); title.textContent = operation.titulo;
            const formula = document.createElement('code'); formula.textContent = formatoTexto(operation.formula);
            const interpretation = document.createElement('p'); interpretation.className = 'calculation-explanation';
            interpretation.textContent = operation.titulo.startsWith('Normalizar fila')
              ? 'Se divide cada elemento de la fila por el pivote para dejar un 1 en la intersección.'
              : operation.titulo.startsWith('Actualizar fila')
                ? 'Se elimina la variable entrante de esta fila para conservar una columna básica identidad.'
                : 'Con la nueva base se recalculan los costos reducidos y se decide si hay otra iteración.';
            operationCard.append(title, formula, interpretation);
            const operationTable = document.createElement('table');
            operationTable.className = 'matrix-table learning-table operation-matrix';
            const head = document.createElement('thead');
            const header = document.createElement('tr');
            ['Fila', ...(stepData.columnas.slice(2, -1)), 'RHS'].forEach(label => {
              const th = document.createElement('th'); th.textContent = label; header.append(th);
            });
            head.append(header);
            const body = document.createElement('tbody');
            operation.filas.forEach(row => {
              const tr = document.createElement('tr');
              const label = document.createElement('th'); label.textContent = row.etiqueta; tr.append(label);
              row.valores.forEach(value => {
                const td = document.createElement('td'); td.textContent = formatoTexto(value); tr.append(td);
              });
              body.append(tr);
            });
            operationTable.append(head, body);
            const operationTableWrap = document.createElement('div');
            operationTableWrap.className = 'table-wrap operation-matrix';
            operationTableWrap.append(operationTable);
            operationCard.append(operationTableWrap);
            operationsSection.append(operationCard);
          });
          block.append(operationsSection);
        }
        container.append(block);
      });
      prepararNavegacionIteraciones(container);
    }


// Mantiene las columnas de restricciones sincronizadas con las variables.
function syncConstraintColumns() {
  const variableNames = [...objectiveFields.querySelectorAll('.variable-label')].map(label => label.textContent);
  const header = document.querySelector('.constraint-head');
  header.replaceChildren();
  [...variableNames, 'Operador', 'RHS', ''].forEach(text => {
    const cell = document.createElement('span');
    cell.textContent = text;
    header.append(cell);
  });
  const columns = `repeat(${variableNames.length}, minmax(42px, 1fr)) 76px minmax(55px, 1fr) 34px`;
  header.style.gridTemplateColumns = columns;
  constraintList.querySelectorAll('.constraint-row').forEach((row, rowIndex) => {
    const operator = row.querySelector('select');
    while (row.querySelectorAll('input[type="number"]').length < variableNames.length + 1) {
      const coefficient = document.createElement('input');
      coefficient.className = 'field'; coefficient.type = 'number'; coefficient.placeholder = '0';
      const index = row.querySelectorAll('input[type="number"]').length;
      coefficient.setAttribute('aria-label', `Coeficiente de ${variableNames[index]} en restricción ${rowIndex + 1}`);
      row.insertBefore(coefficient, operator);
    }
    while (row.querySelectorAll('input[type="number"]').length > variableNames.length + 1) {
      const inputs = row.querySelectorAll('input[type="number"]');
      inputs[inputs.length - 2].remove();
    }
    row.style.gridTemplateColumns = columns;
    row.querySelectorAll('input[type="number"]').forEach((input, index) => {
      input.setAttribute('aria-label', index < variableNames.length ? `Coeficiente de ${variableNames[index]} en restricción ${rowIndex + 1}` : `Lado derecho de restricción ${rowIndex + 1}`);
    });
    row.querySelector('select').setAttribute('aria-label', `Operador de restricción ${rowIndex + 1}`);
    row.querySelector('.delete-row').setAttribute('aria-label', `Eliminar restricción ${rowIndex + 1}`);
  });
}

document.getElementById('add-variable').addEventListener('click', syncConstraintColumns);
document.getElementById('remove-variable').addEventListener('click', syncConstraintColumns);
document.getElementById('add-constraint').addEventListener('click', syncConstraintColumns);
syncConstraintColumns();

const problemForm = document.getElementById('problem-form');
const messageBanner = document.querySelector('.error-banner');
const showMessage = (message, isSuccess = false) => {
  messageBanner.textContent = message;
  messageBanner.classList.toggle('success', isSuccess);
  messageBanner.hidden = false;
};
problemForm.addEventListener('input', () => { if (!ultimoResultado) renderDirectoPendiente(); });
problemForm.addEventListener('change', () => { if (!ultimoResultado) renderDirectoPendiente(); });
problemForm.addEventListener('submit', async event => {
  event.preventDefault();
  const payload = crearPayloadDesdeFormulario();
  const values = [...payload.funcion_objetivo.coeficientes,
    ...payload.restricciones.flatMap(row => [...row.coeficientes, row.lado_derecho])];
  if (values.some(value => value === '' || !Number.isFinite(Number(value)))) {
    showMessage('Error: completa todos los campos con valores numéricos.');
    return;
  }
  try {
    const response = await fetch('/api/resolver', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const result = await response.json();
    if ((!response.ok || !result.ok) && !result.paso_a_paso) {
      throw new Error(result.error || result.mensaje || 'No se pudo resolver el problema.');
    }

    try {
      const graphResponse = await fetch('/api/grafico', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      ultimoGrafico = await graphResponse.json();
      renderGrafico(ultimoGrafico);
    } catch (graphError) {
      ultimoGrafico = null;
      renderGrafico(null);
    }

    document.getElementById('solution-status').textContent = result.estado;
    if (result.estado === 'optimo') {
      ultimoResultado = result;
      ultimoModelo = payload;
      ultimoPaso = result.paso_a_paso;
      indicePasoActual = 0;
      ultimaSensibilidad = result.sensibilidad;
      renderResultado(result);
      renderStepByStep(ultimoPaso);
      renderSensibilidad(ultimaSensibilidad);
      showMessage(result.mensaje, true);
    } else {
      ultimoResultado = null;
      ultimoModelo = payload;
      // Conservar el rastro de fase I cuando el modelo sea infactible y mostrar
      // también los pasos finales de casos no acotados.
      ultimoPaso = result.paso_a_paso || null;
      indicePasoActual = 0;
      ultimaSensibilidad = null;
      renderSensibilidad(null);
      if (ultimoPaso) {
        renderStepByStep(ultimoPaso);
      } else {
        renderStepByStep(null);
        document.getElementById('step-iterations').innerHTML = '<p class="step-empty">No hay iteraciones disponibles para este resultado.</p>';
      }
      renderDirectoPendiente();
      document.getElementById('solution-status').textContent = result.estado;
      document.getElementById('z-qualifier').textContent = result.estado;
      document.getElementById('direct-subtitle').textContent = result.mensaje;
      document.getElementById('objective-calculation').textContent = 'No hay una solución óptima de Z para evaluar.';
      document.getElementById('solution-reading').textContent = result.mensaje;
      renderGrafico(ultimoGrafico);
      showMessage(result.mensaje);
    }
  } catch (error) {
    showMessage(`Error: ${error.message || 'No fue posible conectar con el servidor.'}`);
  }
});

