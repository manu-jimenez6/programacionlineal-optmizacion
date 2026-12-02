"""Cálculos geométricos para representar problemas lineales de dos variables."""
from fractions import Fraction
from itertools import combinations


def _texto(valor):
    valor = Fraction(valor)
    return str(valor.numerator) if valor.denominator == 1 else f"{valor.numerator}/{valor.denominator}"


def _cumple(restriccion, x, y):
    a, b, lado = restriccion
    return a * x + b * y <= lado


def _recortar(poligono, restriccion):
    """Recorta un polígono por el semiplano a*x+b*y<=c."""
    if not poligono:
        return []
    a, b, c = restriccion
    salida = []
    anterior = poligono[-1]
    valor_anterior = a * anterior[0] + b * anterior[1] - c
    for actual in poligono:
        valor_actual = a * actual[0] + b * actual[1] - c
        dentro_anterior, dentro_actual = valor_anterior <= 0, valor_actual <= 0
        if dentro_anterior != dentro_actual:
            proporcion = valor_anterior / (valor_anterior - valor_actual)
            salida.append((anterior[0] + proporcion * (actual[0] - anterior[0]),
                           anterior[1] + proporcion * (actual[1] - anterior[1])))
        if dentro_actual:
            salida.append(actual)
        anterior, valor_anterior = actual, valor_actual
    # Quita puntos consecutivos repetidos que aparecen en intersecciones exactas.
    resultado = []
    for punto in salida:
        if not resultado or punto != resultado[-1]:
            resultado.append(punto)
    if len(resultado) > 1 and resultado[0] == resultado[-1]:
        resultado.pop()
    return resultado


def _mejora_en_direccion(restricciones, objetivo, sentido):
    """Comprueba si una dirección de recesión permite mejorar Z sin límite."""
    direcciones = [(Fraction(1), Fraction(0)), (Fraction(0), Fraction(1))]
    for a, b, _ in restricciones:
        direcciones.extend([(b, -a), (-b, a)])
    for dx, dy in direcciones:
        if dx < 0 or dy < 0 or (dx == 0 and dy == 0):
            continue
        if not all(a * dx + b * dy <= 0 for a, b, _ in restricciones):
            continue
        cambio = objetivo[0] * dx + objetivo[1] * dy
        if (sentido == "maximizar" and cambio > 0) or (sentido == "minimizar" and cambio < 0):
            return True
    return False


def resolver_grafico(problema):
    """Calcula región factible y vértices para el método gráfico (dos variables)."""
    if len(problema.variables) != 2:
        return {"estado": "no_disponible", "mensaje": "El método gráfico solo admite problemas con dos variables."}
    if any(not variable.no_negativa for variable in problema.variables):
        return {"estado": "no_disponible", "mensaje": "El método gráfico requiere variables no negativas."}

    # Todas las restricciones se expresan como a*x+b*y<=c. Las igualdades
    # se representan mediante los dos semiplanos opuestos.
    restricciones = [(Fraction(-1), Fraction(0), Fraction(0)),
                     (Fraction(0), Fraction(-1), Fraction(0))]
    originales = []
    for restriccion in problema.restricciones:
        a, b = restriccion.coeficientes
        c = restriccion.lado_derecho
        original = (a, b, restriccion.operador, c)
        originales.append(original)
        if restriccion.operador == "<=":
            restricciones.append((a, b, c))
        elif restriccion.operador == ">=":
            restricciones.append((-a, -b, -c))
        else:
            restricciones.extend([(a, b, c), (-a, -b, -c)])

    # Escala de dibujo basada en los interceptos visibles; el recorte solo
    # limita la imagen, no se usa para calcular los vértices del modelo.
    escala = Fraction(10)
    for a, b, _, c in originales:
        if a:
            escala = max(escala, abs(c / a) * Fraction(5, 4))
        if b:
            escala = max(escala, abs(c / b) * Fraction(5, 4))
    escala = min(escala, Fraction(100000))
    region = [(Fraction(0), Fraction(0)), (escala, Fraction(0)),
              (escala, escala), (Fraction(0), escala)]
    for restriccion in restricciones:
        region = _recortar(region, restriccion)

    # Intersecciones de fronteras originales y ejes para obtener vértices reales.
    fronteras = [(a, b, c) for a, b, c in restricciones]
    vertices = set()
    for (a1, b1, c1), (a2, b2, c2) in combinations(fronteras, 2):
        determinante = a1 * b2 - a2 * b1
        if determinante == 0:
            continue
        x = (c1 * b2 - c2 * b1) / determinante
        y = (a1 * c2 - a2 * c1) / determinante
        if x >= 0 and y >= 0 and all(_cumple(r, x, y) for r in restricciones):
            vertices.add((x, y))

    for x, y in vertices:
        escala = max(escala, x * Fraction(11, 10), y * Fraction(11, 10))
    escala = min(escala, Fraction(100000))
    region = [(Fraction(0), Fraction(0)), (escala, Fraction(0)),
              (escala, escala), (Fraction(0), escala)]
    for restriccion in restricciones:
        region = _recortar(region, restriccion)

    if not region:
        return {"estado": "infactible", "mensaje": "No existe región factible para graficar.",
                "vertices": [], "region": [], "restricciones": [],
                "x_max": _texto(escala), "y_max": _texto(escala)}

    vertices = sorted(vertices)
    if not vertices:
        return {"estado": "sin_vertices", "mensaje": "La región no tiene vértices identificables.",
                "vertices": [], "region": [[_texto(x), _texto(y)] for x, y in region],
                "restricciones": [], "x_max": _texto(escala), "y_max": _texto(escala)}

    objetivo = problema.funcion_objetivo.coeficientes
    def valor(punto):
        return objetivo[0] * punto[0] + objetivo[1] * punto[1]
    no_acotado = _mejora_en_direccion(
        restricciones, objetivo, problema.funcion_objetivo.sentido
    )
    mejor = None if no_acotado else (max if problema.funcion_objetivo.sentido == "maximizar" else min)(vertices, key=valor)

    lineas = []
    for i, (a, b, operador, c) in enumerate(originales, start=1):
        puntos = []
        if b:
            puntos.extend([(Fraction(0), c / b), (escala, (c - a * escala) / b)])
        elif a:
            x = c / a
            puntos.extend([(x, Fraction(0)), (x, escala)])
        puntos = [(x, y) for x, y in puntos if 0 <= x <= escala and 0 <= y <= escala]
        if len(puntos) >= 2:
            lineas.append({"nombre": f"R{i}", "operador": operador,
                           "puntos": [[_texto(puntos[0][0]), _texto(puntos[0][1])],
                                      [_texto(puntos[1][0]), _texto(puntos[1][1])]]})

    return {
        "estado": "no_acotado" if no_acotado else "optimo",
        "mensaje": "La región factible permite mejorar Z sin límite." if no_acotado else "Región factible y vértices calculados.",
        "variables": [v.nombre for v in problema.variables],
        "region": [[_texto(x), _texto(y)] for x, y in region],
        "vertices": [[_texto(x), _texto(y)] for x, y in vertices],
        "optimo": None if mejor is None else [_texto(mejor[0]), _texto(mejor[1])],
        "z": None if mejor is None else _texto(valor(mejor)), "restricciones": lineas,
        "x_max": _texto(escala), "y_max": _texto(escala),
    }
