
import base64
import binascii
import json
import os
from fractions import Fraction

from flask import Flask, jsonify, render_template, request

from src.models import FuncionObjetivo, Problema, Restriccion, Variable
from src.models.paso_a_paso import PasoAPaso
from src.ui.paso_a_paso import renderizar_paso_a_paso
from src.core.gran_m import resolver_gran_m
from src.core.simplex_revisado import resolver_simplex_revisado
from src.core.sensibilidad import calcular_sensibilidad
from src.visualization.grafico_2d import resolver_grafico


app = Flask(
    __name__,
    template_folder="src/ui",
    static_folder="src/ui",
    static_url_path=""
)
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024

ESQUEMA_MODELO = {
    "type": "OBJECT",
    "properties": {
        "variables": {"type": "ARRAY", "items": {"type": "STRING"}},
        "sentido": {"type": "STRING", "enum": ["maximizar", "minimizar"]},
        "coeficientes_objetivo": {"type": "ARRAY", "items": {"type": "STRING"}},
        "restricciones": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
            "coeficientes": {"type": "ARRAY", "items": {"type": "STRING"}},
            "operador": {"type": "STRING", "enum": ["<=", ">=", "="]},
            "lado_derecho": {"type": "STRING"}},
            "required": ["coeficientes", "operador", "lado_derecho"]}},
        "advertencias": {"type": "ARRAY", "items": {"type": "STRING"}},
        "supuestos": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["variables", "sentido", "coeficientes_objetivo", "restricciones", "advertencias", "supuestos"],
}


def _validar_numero_modelo(valor, etiqueta):
    texto = str(valor).strip().replace(",", ".")
    try:
        numero = Fraction(texto)
    except (ValueError, ZeroDivisionError):
        raise ValueError(f"Gemini devolvió un valor no numérico en {etiqueta}.")
    if numero.denominator == 1:
        return str(numero.numerator)
    decimal = format(float(numero), ".12f").rstrip("0").rstrip(".")
    return decimal


@app.route("/")
def inicio():
    return render_template(
        "index.html",
        paso_a_paso_html=renderizar_paso_a_paso(),
    )


@app.route("/api/resolver", methods=["POST"])
def resolver_problema():

    try:
        datos = request.get_json(silent=True)

        if not isinstance(datos, dict):
            return jsonify({
                "ok": False,
                "error": "No se recibieron datos válidos."
            }), 400

        # 1. Obtener las variables
        variables_datos = datos.get("variables")

        if not isinstance(variables_datos, list) or not variables_datos:
            raise ValueError("Debes ingresar al menos una variable.")

        variables = []

        for variable in variables_datos:
            if not isinstance(variable, dict):
                raise ValueError("El formato de una variable no es válido.")

            nombre = variable.get("nombre")

            if not isinstance(nombre, str) or not nombre.strip():
                raise ValueError("Hay una variable sin nombre.")

            no_negativa = variable.get("no_negativa", True)

            variables.append(
                Variable(
                    nombre=nombre,
                    no_negativa=no_negativa
                )
            )

        # 2. Construir la función objetivo
        objetivo_datos = datos.get("funcion_objetivo")

        if not isinstance(objetivo_datos, dict):
            raise ValueError("La función objetivo no es válida.")

        sentido = objetivo_datos.get("sentido")
        coeficientes_objetivo = objetivo_datos.get("coeficientes")

        if not isinstance(coeficientes_objetivo, list):
            raise ValueError("Faltan los coeficientes de la función objetivo.")

        objetivo = FuncionObjetivo(
            sentido=sentido,
            coeficientes=coeficientes_objetivo
        )

        # 3. Construir las restricciones
        restricciones_datos = datos.get("restricciones")

        if not isinstance(restricciones_datos, list):
            raise ValueError("Las restricciones deben enviarse como una lista.")

        restricciones = []

        for i, restriccion in enumerate(restricciones_datos):

            if not isinstance(restriccion, dict):
                raise ValueError(f"La restricción {i + 1} no es válida.")

            coeficientes = restriccion.get("coeficientes")
            operador = restriccion.get("operador")
            lado_derecho = restriccion.get("lado_derecho")

            if not isinstance(coeficientes, list):
                raise ValueError(
                    f"Faltan los coeficientes de la restricción {i + 1}."
                )

            if lado_derecho is None or str(lado_derecho).strip() == "":
                raise ValueError(
                    f"Falta el lado derecho de la restricción {i + 1}."
                )

            restricciones.append(
                Restriccion(
                    coeficientes=coeficientes,
                    operador=operador,
                    lado_derecho=lado_derecho
                )
            )

        # 4. Construir y validar el problema completo
        problema = Problema(
            variables=variables,
            funcion_objetivo=objetivo,
            restricciones=restricciones
        )

        metodo = datos.get("metodo", "gran_m")
        if metodo == "simplex_revisado":
            resultado = resolver_simplex_revisado(problema)
        elif metodo == "gran_m":
            resultado = resolver_gran_m(problema)
        else:
            raise ValueError("Método de solución inválido.")
        resultado["ok"] = resultado["estado"] in ("optimo", "infactible", "no_acotado")
        if metodo == "simplex_revisado" and "pasos_simplex" in resultado:
            pasos_simplex = resultado.pop("pasos_simplex")
            resultado["paso_a_paso"] = PasoAPaso().generar_simplex_revisado(datos, pasos_simplex)
            resultado["paso_a_paso"]["estado_final"] = resultado["estado"]
            resultado["paso_a_paso"]["mensaje_final"] = resultado["mensaje"]
        if resultado["estado"] == "optimo":
            resultado["sensibilidad"] = calcular_sensibilidad(problema)
        return jsonify(resultado)

    except (ValueError, TypeError, KeyError) as error:

        return jsonify({
            "ok": False,
            "error": str(error)
        }), 400


@app.route("/api/grafico", methods=["POST"])
def generar_grafico():
    """Calcula los datos geométricos del método gráfico para dos variables."""
    try:
        datos = request.get_json(silent=True)
        if not isinstance(datos, dict):
            raise ValueError("No se recibieron datos válidos.")
        variables = [Variable(nombre=v["nombre"], no_negativa=v.get("no_negativa", True))
                     for v in datos.get("variables", [])]
        objetivo_datos = datos.get("funcion_objetivo", {})
        objetivo = FuncionObjetivo(objetivo_datos.get("sentido"), objetivo_datos.get("coeficientes", []))
        restricciones = [Restriccion(r.get("coeficientes", []), r.get("operador"), r.get("lado_derecho"))
                         for r in datos.get("restricciones", [])]
        problema = Problema(variables, objetivo, restricciones)
        return jsonify(resolver_grafico(problema))
    except (KeyError, TypeError, ValueError) as error:
        return jsonify({"estado": "error", "mensaje": str(error)}), 400


@app.route("/api/interpretar-problema", methods=["POST"])
def interpretar_problema():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({"ok": False, "error": "La solicitud no tiene un formato válido."}), 400
    texto = str(datos.get("texto", "")).strip()
    imagen = datos.get("imagen")
    mime = datos.get("tipo_imagen", "")
    if not texto and not imagen:
        return jsonify({"ok": False, "error": "Escribe el enunciado o selecciona una imagen."}), 400
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return jsonify({"ok": False, "error": "Falta configurar GEMINI_API_KEY en el entorno del servidor."}), 503

    try:
        from google import genai
        from google.genai import types

        prompt = ("Extrae el modelo de programación lineal del enunciado. No lo resuelvas. "
                  "Devuelve coeficientes y términos independientes como cadenas numéricas exactas "
                  "(sin separadores de miles; usa punto decimal). Conserva el orden de variables, "
                  "usa cero donde una variable no aparezca en una restricción y convierte las "
                  "desigualdades a <= o >=. Si falta o es ilegible algún dato esencial, añade una "
                  "advertencia clara y no inventes el dato. Si el enunciado no define el dominio, "
                  "anota el supuesto de no negatividad. En variables incluye solo los nombres, "
                  "por ejemplo X1, X2.\n\n" + texto)
        partes = [prompt]
        if imagen:
            if mime not in ("image/png", "image/jpeg", "image/webp"):
                raise ValueError("La imagen debe ser PNG, JPG o WEBP.")
            try:
                contenido = base64.b64decode(imagen, validate=True)
            except (binascii.Error, ValueError):
                raise ValueError("No se pudo leer la imagen seleccionada.")
            if not contenido or len(contenido) > 8 * 1024 * 1024:
                raise ValueError("La imagen debe pesar menos de 8 MB.")
            partes.append(types.Part.from_bytes(data=contenido, mime_type=mime))

        client = genai.Client(api_key=api_key)
        respuesta = client.models.generate_content(
            model=os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
            contents=partes,
            config=types.GenerateContentConfig(response_mime_type="application/json", response_schema=ESQUEMA_MODELO),
        )
        extraido = respuesta.parsed or json.loads(respuesta.text)
        nombres = [str(nombre).strip() for nombre in extraido.get("variables", [])]
        if not nombres or len(nombres) > 12 or any(not nombre for nombre in nombres) or len(set(nombres)) != len(nombres):
            raise ValueError("No se pudieron identificar variables únicas en el enunciado.")
        objetivo = [_validar_numero_modelo(v, "la función objetivo") for v in extraido.get("coeficientes_objetivo", [])]
        restricciones = extraido.get("restricciones", [])
        if len(objetivo) != len(nombres) or not restricciones or len(restricciones) > 40:
            raise ValueError("El modelo extraído está incompleto. Prueba con un enunciado o imagen más clara.")
        limpias = []
        for i, fila in enumerate(restricciones, 1):
            coeficientes, operador = fila.get("coeficientes", []), fila.get("operador")
            if len(coeficientes) != len(nombres) or operador not in ("<=", ">=", "="):
                raise ValueError(f"La restricción {i} tiene datos incompletos o inválidos.")
            limpias.append({"coeficientes": [_validar_numero_modelo(v, f"restricción {i}") for v in coeficientes],
                            "operador": operador, "lado_derecho": _validar_numero_modelo(fila.get("lado_derecho", ""), f"restricción {i}")})
        if extraido.get("sentido") not in ("maximizar", "minimizar"):
            raise ValueError("No se identificó si el problema busca maximizar o minimizar.")
        return jsonify({"ok": True, "modelo": {"variables": [{"nombre": n, "no_negativa": True} for n in nombres],
                        "funcion_objetivo": {"sentido": extraido["sentido"], "coeficientes": objetivo},
                        "restricciones": limpias},
                        "advertencias": extraido.get("advertencias", []), "supuestos": extraido.get("supuestos", [])})
    except ValueError as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    except Exception:
        app.logger.exception("Error al interpretar el problema con Gemini")
        return jsonify({"ok": False, "error": "Gemini no pudo interpretar el ejercicio ahora. Revisa tu conexión o inténtalo de nuevo."}), 502


if __name__ == "__main__":
    app.run(debug=True)


