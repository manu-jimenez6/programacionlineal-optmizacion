"""Componente HTML del panel de iteraciones Paso a Paso."""

from markupsafe import Markup


def renderizar_paso_a_paso():
    """Construye el panel que JavaScript rellena con las iteraciones del API."""
    return Markup(
        '<section class="tab-panel" role="tabpanel" id="panel-steps" '
        'aria-labelledby="tab-steps" hidden>'
        '<article class="data-card">'
        '<h2 class="step-print-title">Procedimiento de solución</h2>'
        '<div class="data-card-header">'
        '<h3>Iteraciones del método</h3>'
        '<div class="step-tools">'
        '<span class="table-note" id="table-method-label">Método Gran M</span>'
        '<button class="soft-button" id="export-step-pdf" type="button" disabled>Exportar paso a paso a PDF</button>'
        '</div>'
        '</div>'
        '<div id="standard-form-block" class="standard-form" hidden>'
        '<h4>Forma Estándar</h4>'
        '<pre id="standard-form-content"></pre>'
        '</div>'
        '<div id="step-iterations" class="step-iterations" aria-live="polite">'
        '<p class="step-empty">Resuelve un problema para ver sus iteraciones.</p>'
        '</div>'
        '</article>'
        '</section>'
    )
