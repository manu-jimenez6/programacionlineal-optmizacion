"""Análisis de sensibilidad de una base óptima en programación lineal."""
from fractions import Fraction
from itertools import combinations


def _inversa(matriz):
    n = len(matriz)
    aumentada = [list(map(Fraction, fila)) + [Fraction(int(i == j)) for j in range(n)]
                 for i, fila in enumerate(matriz)]
    for columna in range(n):
        pivote = next((i for i in range(columna, n) if aumentada[i][columna]), None)
        if pivote is None:
            return None
        aumentada[columna], aumentada[pivote] = aumentada[pivote], aumentada[columna]
        divisor = aumentada[columna][columna]
        aumentada[columna] = [x / divisor for x in aumentada[columna]]
        for i in range(n):
            if i == columna:
                continue
            factor = aumentada[i][columna]
            aumentada[i] = [aumentada[i][j] - factor * aumentada[columna][j]
                            for j in range(2 * n)]
    return [fila[n:] for fila in aumentada]


def _producto(matriz, vector):
    return [sum((a * b for a, b in zip(fila, vector)), Fraction(0)) for fila in matriz]


def _texto(valor):
    if valor == float("inf"):
        return "∞"
    valor = Fraction(valor)
    return str(valor.numerator) if valor.denominator == 1 else f"{valor.numerator}/{valor.denominator}"


def _rango_desde_limites(inferior, superior):
    disminucion = "∞" if inferior == float("-inf") else _texto(-inferior)
    aumento = "∞" if superior == float("inf") else _texto(superior)
    return {"disminucion_permitida": disminucion, "aumento_permitido": aumento,
            "limite_inferior": "-∞" if inferior == float("-inf") else _texto(inferior),
            "limite_superior": "∞" if superior == float("inf") else _texto(superior)}


def _acotar(intervalo, coeficiente, requerido):
    """Agrega la condición coeficiente*t >= requerido al intervalo."""
    inferior, superior = intervalo
    if coeficiente > 0:
        inferior = max(inferior, requerido / coeficiente)
    elif coeficiente < 0:
        superior = min(superior, requerido / coeficiente)
    elif requerido > 0:
        return None
    return (inferior, superior) if inferior <= superior else None


def calcular_sensibilidad(problema):
    """Calcula precios sombra, costos reducidos y rangos para una base óptima.

    Busca una base factible y óptima entre las columnas de decisión, holgura y
    exceso. Se limita la búsqueda a 100 000 combinaciones para no bloquear la app.
    """
    m, n = len(problema.restricciones), len(problema.variables)
    if m == 0:
        return {"estado": "no_disponible", "mensaje": "Se requieren restricciones para calcular sensibilidad."}

    filas, rhs, signos, operadores = [], [], [], []
    for restriccion in problema.restricciones:
        fila, lado, operador = list(restriccion.coeficientes), restriccion.lado_derecho, restriccion.operador
        signo = Fraction(1)
        if lado < 0:
            signo = Fraction(-1)
            fila = [-x for x in fila]
            lado = -lado
            operador = {"<=": ">=", ">=": "<=", "=": "="}[operador]
        filas.append(fila)
        rhs.append(lado)
        signos.append(signo)
        operadores.append(operador)

    columnas = [[filas[i][j] for i in range(m)] for j in range(n)]
    nombres = [v.nombre for v in problema.variables]
    costos = []
    sentido = Fraction(1) if problema.funcion_objetivo.sentido == "maximizar" else Fraction(-1)
    for c in problema.funcion_objetivo.coeficientes:
        costos.append(sentido * c)
    tipos_columna = ["decision"] * n
    for i, operador in enumerate(operadores):
        if operador == "<=":
            columnas.append([Fraction(int(k == i)) for k in range(m)])
            nombres.append(f"S{i + 1}")
            costos.append(Fraction(0))
            tipos_columna.append("auxiliar")
        elif operador == ">=":
            columnas.append([Fraction(-int(k == i)) for k in range(m)])
            nombres.append(f"E{i + 1}")
            costos.append(Fraction(0))
            tipos_columna.append("auxiliar")

    total_combinaciones = 1
    for k in range(m):
        total_combinaciones = total_combinaciones * (len(columnas) - k) // (k + 1)
        if total_combinaciones > 100000:
            return {"estado": "no_disponible", "mensaje": "El modelo es demasiado grande para calcular los rangos de sensibilidad en esta versión."}

    base_elegida = None
    inversa_elegida = None
    valores_base = None
    reducidos_elegidos = None
    y_elegido = None
    for base in combinations(range(len(columnas)), m):
        matriz_base = [[columnas[j][i] for j in base] for i in range(m)]
        inversa = _inversa(matriz_base)
        if inversa is None:
            continue
        valores = _producto(inversa, rhs)
        if any(x < 0 for x in valores):
            continue
        costos_base = [costos[j] for j in base]
        y = [sum((costos_base[i] * inversa[i][k] for i in range(m)), Fraction(0))
             for k in range(m)]
        reducidos = [costos[j] - sum((y[i] * columnas[j][i] for i in range(m)), Fraction(0))
                     for j in range(len(columnas))]
        if any(reducidos[j] > 0 for j in range(len(columnas)) if j not in base):
            continue
        base_elegida, inversa_elegida = list(base), inversa
        valores_base, reducidos_elegidos, y_elegido = valores, reducidos, y
        break

    if base_elegida is None:
        return {"estado": "no_disponible", "mensaje": "No fue posible identificar una base óptima estable para este análisis."}

    precios = []
    rhs_rangos = []
    for i, restriccion in enumerate(problema.restricciones):
        precio = sentido * signos[i] * y_elegido[i]
        precios.append({"restriccion": f"R{i + 1}", "valor": _texto(precio),
                        "interpretacion": f"Por cada unidad que aumenta el lado derecho, Z cambia aproximadamente {_texto(precio)} mientras se mantenga esta base."})
        inferior, superior = float("-inf"), float("inf")
        for k, x in enumerate(valores_base):
            alpha = inversa_elegida[k][i] * signos[i]
            if alpha > 0:
                inferior = max(inferior, -x / alpha)
            elif alpha < 0:
                superior = min(superior, -x / alpha)
        limite_inferior_actual = ("-∞" if inferior == float("-inf") else
                                  _texto(restriccion.lado_derecho + inferior))
        limite_superior_actual = ("∞" if superior == float("inf") else
                                  _texto(restriccion.lado_derecho + superior))
        rhs_rangos.append({"restriccion": f"R{i + 1}",
                           "lado_derecho_actual": _texto(restriccion.lado_derecho),
                           "limite_inferior_actual": limite_inferior_actual,
                           "limite_superior_actual": limite_superior_actual,
                           **_rango_desde_limites(inferior, superior)})

    reducidos = []
    for j in range(n):
        valor = sentido * reducidos_elegidos[j]
        reducidos.append({"variable": nombres[j], "valor": _texto(valor),
                          "estado": "Básica" if j in base_elegida else "No básica"})

    rangos_objetivo = []
    for j in range(n):
        if j in base_elegida:
            fila_base = base_elegida.index(j)
            intervalo = (float("-inf"), float("inf"))
            for k in range(len(columnas)):
                if k in base_elegida:
                    continue
                direccion = _producto(inversa_elegida, columnas[k])
                alpha = direccion[fila_base]
                intervalo = _acotar(intervalo, alpha, reducidos_elegidos[k])
                if intervalo is None:
                    break
        else:
            intervalo = _acotar((float("-inf"), float("inf")), Fraction(-1), reducidos_elegidos[j])
        if intervalo is None:
            rangos_objetivo.append({"variable": nombres[j], "estado": "degenerada", **_rango_desde_limites(Fraction(0), Fraction(0))})
            continue
        inferior, superior = intervalo
        if sentido < 0:
            inferior, superior = -superior, -inferior
        rangos_objetivo.append({"variable": nombres[j], "coeficiente_actual": _texto(problema.funcion_objetivo.coeficientes[j]),
                                **_rango_desde_limites(inferior, superior)})

    return {"estado": "disponible", "mensaje": "Rangos calculados manteniendo fija la base óptima actual.",
            "precios_sombra": precios, "costos_reducidos": reducidos,
            "rangos_lados_derechos": rhs_rangos,
            "rangos_coeficientes_objetivo": rangos_objetivo}
