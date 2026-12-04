# programacionlineal-optimizacion

## Asistente de importación con Gemini

El asistente interpreta enunciados escritos o imágenes (PNG, JPG y WEBP) y prepara un modelo para revisar. Gemini solo extrae los datos; la optimización se realiza con los algoritmos propios de la aplicación.

1. Instala las dependencias: `pip install -r requirements.txt`.
2. Crea una clave de Gemini API en Google AI Studio y configúrala en el entorno donde se inicia Flask.

En PowerShell, solo para la terminal actual:

```powershell
$env:GEMINI_API_KEY = "tu-clave"
python app.py
```

El modelo predeterminado es `gemini-3.5-flash-lite`. Se puede cambiar definiendo `GEMINI_MODEL`. La clave nunca se guarda en el código ni se envía al navegador. Si la variable no está configurada, el resto de la aplicación funciona normalmente y la importación con IA muestra un aviso.
