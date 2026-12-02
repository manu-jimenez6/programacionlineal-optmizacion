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
let ultimoGrafico = null;
let ultimoPaso = null;
let ultimaSensibilidad = null;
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

function renderResultado(result) {
  if (!result || result.estado !== 'optimo') return;
  document.getElementById('solution-variables').innerHTML = Object.entries(result.variables)
    .map(([nombre, valor]) => `<p class="metric-value">${escapar(nombre)}: ${formatoNumero(valor)}</p>`).join('');
  document.getElementById('solution-z').textContent = formatoNumero(result.z);
  document.getElementById('constraint-results').innerHTML = result.restricciones.map(r =>
    `<tr><td><strong>${escapar(r.nombre)}</strong></td><td>${formatoNumero(r.lado_derecho)}</td><td>${formatoNumero(r.usado)}</td><td>${formatoNumero(r.holgura_exceso)}</td><td><span class="pill">${escapar(r.estado)}</span></td></tr>`
  ).join('');
}

function renderSensibilidad(datos) {
  const mensaje = document.getElementById('sensitivity-message');
  const sombra = document.getElementById('shadow-price-results');
  const reducidos = document.getElementById('reduced-cost-results');
  const rangosRhs = document.getElementById('rhs-range-results');
  const rangosObjetivo = document.getElementById('objective-range-results');
  if (!datos || datos.estado !== 'disponible') {
    mensaje.textContent = datos?.mensaje || 'Resuelve el problema para calcular el análisis de sensibilidad.';
    sombra.innerHTML = '<tr><td colspan="3">Análisis no disponible.</td></tr>';
    reducidos.innerHTML = '<tr><td colspan="3">Análisis no disponible.</td></tr>';
    rangosRhs.innerHTML = '<tr><td colspan="4">Análisis no disponible.</td></tr>';
    rangosObjetivo.innerHTML = '<tr><td colspan="4">Análisis no disponible.</td></tr>';
    return;
  }
  mensaje.textContent = datos.mensaje;
  sombra.innerHTML = datos.precios_sombra.map(item => `<tr><td><strong>${escapar(item.restriccion)}</strong></td><td>${formatoNumero(item.valor)}</td><td>${escapar(formatoTexto(item.interpretacion))}</td></tr>`).join('');
  reducidos.innerHTML = datos.costos_reducidos.map(item => `<tr><td><strong>${escapar(item.variable)}</strong></td><td>${formatoNumero(item.valor)}</td><td>${escapar(item.estado)}</td></tr>`).join('');
  rangosRhs.innerHTML = datos.rangos_lados_derechos.map(item => `<tr><td><strong>${escapar(item.restriccion)}</strong></td><td>${formatoNumero(item.lado_derecho_actual)}</td><td>${formatoNumero(item.disminucion_permitida)}</td><td>${formatoNumero(item.aumento_permitido)}</td></tr>`).join('');
  rangosObjetivo.innerHTML = datos.rangos_coeficientes_objetivo.map(item => `<tr><td><strong>${escapar(item.variable)}</strong></td><td>${formatoNumero(item.coeficiente_actual ?? '—')}</td><td>${formatoNumero(item.disminucion_permitida)}</td><td>${formatoNumero(item.aumento_permitido)}</td></tr>`).join('');
}

function renderGrafico(grafico) {
  const canvas = document.getElementById('graph-canvas');
  const message = document.getElementById('graph-message');
  const summary = document.getElementById('graph-summary');
  canvas.replaceChildren();
  summary.replaceChildren();
  if (!grafico || !['optimo', 'no_acotado'].includes(grafico.estado)) {
    message.textContent = grafico?.mensaje || 'Resuelve un problema de dos variables para generar la región factible.';
    return;
  }
  message.textContent = grafico.estado === 'no_acotado'
    ? grafico.mensaje
    : 'Región factible (sombreada), restricciones y vértices candidatos.';
  const [xmax, ymax] = [Number(grafico.x_max.split('/').length === 2 ? grafico.x_max.split('/').map(Number).reduce((a,b)=>a/b) : grafico.x_max), Number(grafico.y_max.split('/').length === 2 ? grafico.y_max.split('/').map(Number).reduce((a,b)=>a/b) : grafico.y_max)];
  const W = 640, H = 400, left = 48, right = 20, top = 18, bottom = 42;
  const plotW = W - left - right, plotH = H - top - bottom;
  const num = value => value.includes('/') ? value.split('/').map(Number).reduce((a,b)=>a/b) : Number(value);
  const px = x => left + num(x) / xmax * plotW;
  const py = y => top + plotH - num(y) / ymax * plotH;
  const polygon = grafico.region.map(p => `${px(p[0])},${py(p[1])}`).join(' ');
  const grid = Array.from({length: 6}, (_, i) => {
    const gx = left + i * plotW / 5, gy = top + i * plotH / 5;
    return `<line x1="${gx}" y1="${top}" x2="${gx}" y2="${top + plotH}" class="graph-grid"/><line x1="${left}" y1="${gy}" x2="${left + plotW}" y2="${gy}" class="graph-grid"/>`;
  }).join('');
  const lines = grafico.restricciones.map((r, i) => {
    const color = ['#7c3aed', '#0284c7', '#db2777', '#ea580c', '#059669'][i % 5];
    return `<line x1="${px(r.puntos[0][0])}" y1="${py(r.puntos[0][1])}" x2="${px(r.puntos[1][0])}" y2="${py(r.puntos[1][1])}" stroke="${color}" stroke-width="2"/><text x="${px(r.puntos[1][0]) + 5}" y="${py(r.puntos[1][1]) - 5}" fill="${color}" class="graph-label">${escapar(r.nombre)}</text>`;
  }).join('');
  const points = grafico.vertices.map(p => `<circle cx="${px(p[0])}" cy="${py(p[1])}" r="4" class="graph-vertex"><title>(${formatoNumero(p[0])}, ${formatoNumero(p[1])})</title></circle>`).join('');
  const optimum = grafico.optimo ? `<circle cx="${px(grafico.optimo[0])}" cy="${py(grafico.optimo[1])}" r="7" class="graph-optimum"><title>Óptimo (${formatoNumero(grafico.optimo[0])}, ${formatoNumero(grafico.optimo[1])})</title></circle>` : '';
  canvas.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de la región factible">${grid}<polygon points="${polygon}" class="feasible-region"/>${lines}<line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" class="graph-axis"/><line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" class="graph-axis"/>${points}${optimum}<text x="${left + plotW - 5}" y="${H - 8}" class="graph-label">${escapar(grafico.variables[0])}</text><text x="8" y="${top + 8}" class="graph-label">${escapar(grafico.variables[1])}</text></svg>`;
  summary.innerHTML = grafico.optimo
    ? `<strong>Óptimo:</strong> ${escapar(grafico.variables[0])} = ${formatoNumero(grafico.optimo[0])}, ${escapar(grafico.variables[1])} = ${formatoNumero(grafico.optimo[1])}; Z = ${formatoNumero(grafico.z)}. <span>${grafico.vertices.length} vértices factibles.</span>`
    : `<strong>Sin óptimo finito.</strong> <span>${grafico.vertices.length} vértices factibles visibles.</span>`;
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
  panelPasos.querySelectorAll('button').forEach(button => button.remove());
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
    ultimoResultado = ultimoGrafico = ultimoPaso = ultimaSensibilidad = null;
    renderGrafico(null); renderSensibilidad(null); renderStepByStep(null);
    document.getElementById('solution-status').textContent = 'Pendiente';
    document.getElementById('solution-variables').innerHTML = '<p class="metric-value">—</p>';
    document.getElementById('solution-z').textContent = '—';
    document.getElementById('constraint-results').innerHTML = '<tr><td colspan="5">Resuelve el problema para ver los resultados.</td></tr>';
    showMessage(`Problema cargado desde ${file.name}.`, true);
  } catch (error) {
    showMessage(`No se pudo cargar el archivo: ${error.message}`);
  } finally {
    event.target.value = '';
  }
});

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
        ratio.textContent = formatoTexto(`Prueba de la razón mínima: ${iteration.prueba_razon_minima || 'No disponible.'}`);
        const pivot = document.createElement('p');
        pivot.className = 'step-detail';
        pivot.textContent = formatoTexto(`Pivote: ${iteration.pivote || 'No disponible.'}`);
        reason.append(ratio, pivot);
        if (iteration.posicion_pivote) {
          const location = document.createElement('p');
          location.className = 'pivot-location';
          location.textContent = `Intersección resaltada: ${iteration.posicion_pivote.etiqueta} (${iteration.fila_pivote} sale). Esa celda es el pivote.`;
          reason.append(location);
        }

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
        block.append(reason, tableWrap);
        container.append(block);
      });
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
    if (!response.ok || !result.ok) throw new Error(result.error || result.mensaje || 'No se pudo resolver el problema.');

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
      ultimoPaso = result.paso_a_paso;
      ultimaSensibilidad = result.sensibilidad;
      renderResultado(result);
      renderStepByStep(ultimoPaso);
      renderSensibilidad(ultimaSensibilidad);
      showMessage(result.mensaje, true);
    } else {
      ultimoResultado = null;
      ultimoPaso = null;
      ultimaSensibilidad = null;
      renderSensibilidad(null);
      document.getElementById('step-iterations').innerHTML = '<p class="step-empty">No hay iteraciones disponibles para este resultado.</p>';
      document.getElementById('solution-variables').innerHTML = '<p class="metric-value">—</p>';
      document.getElementById('solution-z').textContent = '—';
      document.getElementById('constraint-results').innerHTML = `<tr><td colspan="5">${result.mensaje}</td></tr>`;
      renderGrafico(ultimoGrafico);
      showMessage(result.mensaje);
    }
  } catch (error) {
    showMessage(`Error: ${error.message || 'No fue posible conectar con el servidor.'}`);
  }
});

