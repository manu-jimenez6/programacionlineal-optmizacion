# Óptima: programación lineal

Aplicación web educativa para crear y resolver problemas de programación lineal, consultar el procedimiento y analizar los resultados.

## Requisitos

- Python 3.10 o superior.
- Una API key de Gemini solo si se quiere usar la importación de ejercicios por texto o imagen.

## Instalación y ejecución en Windows

Abre PowerShell en la carpeta del proyecto y ejecuta:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

Flask mostrará una dirección local, normalmente `http://127.0.0.1:5000`. Ábrela en el navegador. Para detener el servidor, vuelve a PowerShell y pulsa `Ctrl+C`.

Si PowerShell impide activar el entorno virtual, puedes omitir la activación y ejecutar los comandos con el Python del entorno:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

## Configurar Gemini (opcional)

La clave se crea en [Google AI Studio](https://aistudio.google.com/app/apikey). En la misma ventana de PowerShell donde inicias la aplicación, configúrala antes de `python app.py`:

```powershell
$env:GEMINI_API_KEY = "PEGA_AQUI_TU_CLAVE"
python app.py
```

La variable solo dura mientras esa ventana permanezca abierta. Sin ella, la aplicación funciona y las demás herramientas siguen disponibles, pero la importación con Gemini no.

El importador acepta un enunciado escrito o una imagen PNG, JPG o WEBP. Gemini devuelve una propuesta de variables, función objetivo y restricciones para que la revises y cargues al formulario. La IA no resuelve el problema: el cálculo lo hacen los algoritmos de la aplicación. El modelo predeterminado se configura en `app.py` como `gemini-3.5-flash-lite`; puede cambiarse con la variable opcional `GEMINI_MODEL`.

## Cómo funciona

1. En el panel de configuración define si quieres maximizar o minimizar, el método, las variables, la función objetivo y las restricciones. También puedes cargar un problema JSON o importar uno con Gemini.
2. Al resolver, el navegador envía el modelo a Flask. El servidor valida y construye las estructuras del problema antes de llamar al método elegido.
3. El motor propio calcula la solución con Gran M o Simplex Revisado y prepara el historial de iteraciones. No se usa Gemini ni una librería externa para producir la solución matemática.
4. El panel de resultados presenta la solución directa, el paso a paso, el método gráfico para modelos de dos variables y el análisis de sensibilidad cuando está disponible.
5. Puedes guardar y cargar problemas en JSON, y exportar el paso a paso a PDF desde la interfaz de impresión del navegador.

## Estructura del proyecto

| Ruta | Responsabilidad |
| --- | --- |
| `app.py` | Aplicación Flask y API para resolver, graficar e interpretar enunciados con Gemini. |
| `src/models/` | Variables, función objetivo, restricciones, problema, resultados y números. |
| `src/core/` | Gran M, Simplex Revisado, forma estándar, aritmética, casos especiales y sensibilidad. |
| `src/services/` | Validación, coordinación de solución e historial. |
| `src/visualization/` | Datos del gráfico 2D y presentación de tableaux. |
| `src/persistence/` | Guardado/carga JSON y exportación a PDF. |
| `src/ui/` | Interfaz web, estilos y lógica del navegador. |
| `requirements.txt` | Dependencias de Python. |

## Comprobación manual existente

El archivo `probar_modelo.py` contiene comprobaciones de creación y validación de modelos. Para ejecutarlo desde la carpeta del proyecto:

```powershell
python probar_modelo.py
```
