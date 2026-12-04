from fractions import Fraction


def _mostrar(numero):
    "esto es para mostrar fracciones de manera bonita basicamente"
    numero = Fraction(numero)
    return str(numero.numerator) if numero.denominator == 1 else f"{numero.numerator}/{numero.denominator}"


def _mostrar_costo(costo):
    normal, m = costo if isinstance(costo, tuple) else (costo, Fraction(0))
    if m == 0:
        return _mostrar(normal)
    termino_m = "M" if abs(m) == 1 else f"{_mostrar(abs(m))}M"
    if m < 0:
        return f"{_mostrar(normal)} - {termino_m}" if normal else f"-{termino_m}"
    return f"{_mostrar(normal)} + {termino_m}" if normal else termino_m


def resolver_gran_m(problema):

    columnas = []
    costos = []
    nombres = []
    filas = []
    lados = []
    base = []
    tipos = []
    artificiales = set()

    # Primero normalizan RHS negativos y se crean las columnas de decision.
    for j, variable in enumerate(problema.variables):
        if not variable.no_negativa:
            raise ValueError("Por ahora todas las variables deben ser no negativas.")
        nombres.append(variable.nombre)
        c = problema.funcion_objetivo.coeficientes[j]
        costos.append(c if problema.funcion_objetivo.sentido == "maximizar" else -c)

    for restriccion in problema.restricciones:
        fila = list(restriccion.coeficientes)
        rhs = restriccion.lado_derecho
        operador = restriccion.operador
        if rhs < 0:
            fila = [-valor for valor in fila]
            rhs = -rhs
            operador = {"<=": ">=", ">=": "<=", "=": "="}[operador]
        filas.append(fila)
        lados.append(rhs)
        tipos.append(operador)

    # Las columnas de decision se crean despues de normalizar cada fila.
    for j in range(len(problema.variables)):
        columnas.append([fila[j] for fila in filas])

    # Slack for <=; surplus and artificial for >=; artificial for =.
    base = [None] * len(filas)
    for i, operador in enumerate(tipos):
        if operador == "<=":
            columna = [Fraction(int(k == i)) for k in range(len(filas))]
            columnas.append(columna)
            nombres.append(f"S{i + 1}")
            costos.append((Fraction(0), Fraction(0)))
            base[i] = len(columnas) - 1
        else:
            if operador == ">=":
                columna = [Fraction(-int(k == i)) for k in range(len(filas))]
                columnas.append(columna)
                nombres.append(f"E{i + 1}")
                costos.append((Fraction(0), Fraction(0)))
            columna = [Fraction(int(k == i)) for k in range(len(filas))]
            columnas.append(columna)
            nombres.append(f"A{i + 1}")
            costos.append((Fraction(0), Fraction(-1)))
            base[i] = len(columnas) - 1
            artificiales.add(base[i])

    # Cada fila representa una ecuacion; se pivotea hasta que no haya mejora.
    tabla = []
    for i in range(len(filas)):
        fila = [columna[i] for columna in columnas]
        tabla.append([Fraction(v) for v in fila] + [Fraction(lados[i])])

    def costo_base(i):
        j = base[i]
        if isinstance(costos[j], tuple):
            return costos[j]
        return (costos[j], Fraction(0))

    max_iteraciones = max(100, 20 * (len(tabla) + len(columnas)))
    pasos = []

    def guardar_paso(numero, reducidos, entra=None, sale=None, razon="", pivote=None,
                     razones=None, operaciones=None, criterio_entrada=""):
        filas_paso = []
        for i, fila in enumerate(tabla):
            registro = {"Base": nombres[base[i]], "Cb": _mostrar_costo(costos[base[i]])}
            registro.update({nombres[j]: _mostrar(fila[j]) for j in range(len(columnas))})
            registro["RHS"] = _mostrar(fila[-1])
            filas_paso.append(registro)
        registro_reducidos = {"Base": "Cj-Zj", "Cb": ""}
        registro_reducidos.update({nombres[j]: _mostrar_costo(reducidos[j]) for j in range(len(columnas))})
        registro_reducidos["RHS"] = ""
        filas_paso.append(registro_reducidos)
        paso = {
            "numero": numero,
            "justificacion": (f"Entra {nombres[entra]} y sale {nombres[base[sale]]}." if entra is not None
                              else "Criterio de optimalidad satisfecho: no hay costos reducidos que mejoren Z."),
            "prueba_razon_minima": razon or "No aplica: solución óptima alcanzada.",
            "pivote": _mostrar(pivote) if pivote is not None else "No aplica.",
            "columna_pivote": nombres[entra] if entra is not None else None,
            "fila_pivote_indice": sale if sale is not None else None,
            "fila_pivote": nombres[base[sale]] if sale is not None else None,
            "posicion_pivote": {"fila": sale + 1, "columna": entra + 1,
                                "etiqueta": f"fila {sale + 1}, columna {nombres[entra]}"}
                               if entra is not None else None,
            "criterio_entrada": criterio_entrada,
            "costos_reducidos": [
                {"variable": nombres[j], "valor": _mostrar_costo(reducidos[j]),
                 "mejora": reducidos[j][1] > 0 or (reducidos[j][1] == 0 and reducidos[j][0] > 0)}
                for j in range(len(columnas))
            ],
            "razones": razones or [],
            "elementos_matriz": [*nombres, "RHS"],
            "operaciones": operaciones or [],
            "filas": filas_paso,
        }
        pasos.append(paso)
        return paso

    for _ in range(max_iteraciones):
        reducidos = []
        for j in range(len(columnas)):
            cb_a = sum((costo_base(i)[0] * tabla[i][j] for i in range(len(tabla))), Fraction(0))
            cb_m = sum((costo_base(i)[1] * tabla[i][j] for i in range(len(tabla))), Fraction(0))
            cj = costos[j] if isinstance(costos[j], tuple) else (costos[j], Fraction(0))
            reducidos.append((cj[0] - cb_a, cj[1] - cb_m))

        # M es simbolicamente mayor que cualquier numero: primero comparamos
        # su coeficiente y luego la parte normal.
        entra = next((j for j, c in enumerate(reducidos)
                      if c[1] > 0 or (c[1] == 0 and c[0] > 0)), None)
        if entra is None:
            guardar_paso(len(pasos), reducidos,
                         criterio_entrada="Todos los costos reducidos cumplen Cj-Zj ≤ 0; se alcanza el óptimo.")
            break

        candidatos = [(tabla[i][-1] / tabla[i][entra], i)
                      for i in range(len(tabla)) if tabla[i][entra] > 0]
        if not candidatos:
            return {"estado": "no_acotado", "mensaje": "El problema tiene una solucion no acotada."}
        _, sale = min(candidatos)

        pivote = tabla[sale][entra]
        razones = []
        for i, fila in enumerate(tabla):
            coeficiente = fila[entra]
            valido = coeficiente > 0
            razones.append({
                "fila": i + 1,
                "base": nombres[base[i]],
                "rhs": _mostrar(fila[-1]),
                "coeficiente": _mostrar(coeficiente),
                "razon": _mostrar(fila[-1] / coeficiente) if valido else "—",
                "valida": valido,
                "elegida": i == sale,
            })
        razones_texto = ", ".join(
            f"{_mostrar(tabla[i][-1])}/{_mostrar(tabla[i][entra])} = {_mostrar(tabla[i][-1] / tabla[i][entra])} ({nombres[base[i]]})"
            for _, i in sorted(candidatos)
        )
        razon_minima = min(candidatos)[0]
        hay_empate = sum(1 for razon, _ in candidatos if razon == razon_minima) > 1
        desempate_texto = " En empate se elige la primera fila." if hay_empate else ""
        reducido_entrada = reducidos[entra]
        criterio_sentido = (
            "Como es minimización, el solver convierte el objetivo a maximizar −Z. "
            if problema.funcion_objetivo.sentido == "minimizar" else ""
        )
        razon_entrada = (
            f"{criterio_sentido}Se selecciona {nombres[entra]} porque su costo reducido "
            f"Cj-Zj = {_mostrar_costo(reducido_entrada)} es positivo. "
            "Si hay varias candidatas, se toma la primera columna de izquierda a derecha; "
            "con Gran M se compara primero el coeficiente de M."
        )
        paso = guardar_paso(
            len(pasos), reducidos, entra, sale,
            f"Razones válidas: {razones_texto}. Mínima: {_mostrar(razon_minima)}.{desempate_texto}",
            pivote, razones=razones, criterio_entrada=razon_entrada,
        )

        fila_pivote_antes = list(tabla[sale])
        fila_pivote_nueva = [v / pivote for v in fila_pivote_antes]

        def vector_texto(vector):
            return [_mostrar(v) for v in vector[:-1]] + [_mostrar(vector[-1])]

        operaciones = [{
            "titulo": f"Normalizar fila {sale + 1}",
            "formula": f"R{sale + 1}' = R{sale + 1} ÷ {_mostrar(pivote)}",
            "filas": [
                {"etiqueta": f"R{sale + 1} antes", "valores": vector_texto(fila_pivote_antes)},
                {"etiqueta": f"R{sale + 1}' pivote", "valores": vector_texto(fila_pivote_nueva)},
            ],
        }]
        tabla_nueva = [list(fila) for fila in tabla]
        tabla_nueva[sale] = fila_pivote_nueva
        for i in range(len(tabla)):
            if i != sale:
                fila_antes = list(tabla[i])
                factor = fila_antes[entra]
                fila_actualizada = [fila_antes[j] - factor * fila_pivote_nueva[j]
                                    for j in range(len(columnas) + 1)]
                operaciones.append({
                    "titulo": f"Actualizar fila {i + 1}",
                    "formula": (f"R{i + 1}' = R{i + 1} - ({_mostrar(factor)}) × R{sale + 1}'"
                                if factor else f"R{i + 1} se conserva (coeficiente pivote igual a 0)"),
                    "filas": [
                        {"etiqueta": f"R{i + 1} antes", "valores": vector_texto(fila_antes)},
                        {"etiqueta": f"R{sale + 1}' pivote", "valores": vector_texto(fila_pivote_nueva)},
                        {"etiqueta": f"R{i + 1}' resultado", "valores": vector_texto(fila_actualizada)},
                    ],
                })
                tabla_nueva[i] = fila_actualizada
        paso["operaciones"] = operaciones
        tabla = tabla_nueva
        base[sale] = entra
        reducidos_siguientes = []
        for j in range(len(columnas)):
            cb_a = sum((costo_base(i)[0] * tabla[i][j] for i in range(len(tabla))), Fraction(0))
            cb_m = sum((costo_base(i)[1] * tabla[i][j] for i in range(len(tabla))), Fraction(0))
            cj = costos[j] if isinstance(costos[j], tuple) else (costos[j], Fraction(0))
            reducidos_siguientes.append((cj[0] - cb_a, cj[1] - cb_m))
        paso["operaciones"].append({
            "titulo": "Recalcular la fila Cj-Zj con la nueva base",
            "formula": "Cj-Zj = Cj - Σ(Cb × coeficiente de columna), usando la base actualizada",
            "filas": [{
                "etiqueta": "Cj-Zj siguiente",
                "valores": [_mostrar_costo(valor) for valor in reducidos_siguientes] + [""],
            }],
        })
    else:
        return {"estado": "error", "mensaje": "El metodo excedio el limite de iteraciones."}

    # Si una artificial sigue positiva, las restricciones son incompatibles.
    for i, j in enumerate(base):
        if j in artificiales and tabla[i][-1] != 0:
            return {"estado": "infactible", "mensaje": "El problema no tiene solucion factible."}

    valores = [Fraction(0) for _ in nombres]
    for i, j in enumerate(base):
        valores[j] = tabla[i][-1]
    variables = {nombre: _mostrar(valores[i]) for i, nombre in enumerate(nombres[:len(problema.variables)])}
    z = sum((c * valores[j] for j, c in enumerate(problema.funcion_objetivo.coeficientes)), Fraction(0))

    restricciones_resultado = []
    x = [valores[j] for j in range(len(problema.variables))]
    for i, r in enumerate(problema.restricciones):
        usado = sum((a * b for a, b in zip(r.coeficientes, x)), Fraction(0))
        diferencia = r.lado_derecho - usado
        holgura = diferencia if r.operador == "<=" else (-diferencia if r.operador == ">=" else Fraction(0))
        restricciones_resultado.append({
            "nombre": f"R{i + 1}", "usado": _mostrar(usado),
            "lado_derecho": _mostrar(r.lado_derecho), "holgura_exceso": _mostrar(holgura),
            "estado": "Activa" if holgura == 0 else "Con holgura/exceso"
        })

    return {"estado": "optimo", "mensaje": "Solucion optima encontrada.",
            "variables": variables, "z": _mostrar(z), "restricciones": restricciones_resultado,
            "paso_a_paso": {"metodo": "gran_m", "columnas": ["Base", "Cb", *nombres, "RHS"],
                            "iteraciones": pasos}}
