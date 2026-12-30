# Crea tu Mat — API independiente

Esta API **no** modifica `checkout-api` ni el checkout normal de la tienda.

## Endpoints (Lambda Node.js 20+)

Handler: `src/index.handler` (ES module)

- `POST /quote`: body `{"quantity":5,"promotion":"volume20"}`
- `POST /checkout`: mismo body; crea una sesion de Stripe cuando la API este habilitada.
- `GET /session?session_id=cs_...`: valida el pago con Stripe en Lambda y devuelve datos limitados para el comprobante de Next.js; requiere configurar esta ruta en API Gateway.
- `POST /webhook`: recibe eventos firmados de Stripe con cuerpo **raw**, sin alterarlo y sin autenticacion de API Gateway que impida a Stripe enviar eventos. Verifica firma, fuente y total en backend; no guarda pedidos en otra base de datos.
- `OPTIONS`: preflight CORS para el origen permitido.

En API Gateway HTTP API / Lambda Function URL se deben definir correctamente la ruta y CORS; no dar acceso publico a secretos. La tienda consulta `POST /checkout` con `{"action":"pricing"}` sin crear sesiones. Envía la revisión devuelta junto con cantidad y promoción al comprar. Lambda recalcula el total. Un 409 exige volver a consultar y confirmar. Los identificadores single10, msi15 y volume20 son estables aunque cambien los porcentajes. Stripe determina la elegibilidad de MSI.

## Variables de entorno de la Lambda

- `PERSONALIZED_MAT_STRIPE_SECRET_NAME` (opcional): nombre del secreto en AWS Secrets Manager. Por defecto usa **`eternancy/STRIPE_SECRET_KEY`**, el mismo secreto de producción del checkout normal. La Lambda personalizada necesita permiso IAM `secretsmanager:GetSecretValue` sobre este secreto. No cambiar su contenido ni crear otro.
- `PERSONALIZED_MAT_SITE_ORIGIN`: origen publico exacto del sitio, por ejemplo `https://www.melocotonmove.com`, sin slash final, query ni ruta. Usado en Stripe redirects y CORS.
- `PERSONALIZED_MAT_WEBHOOK_SECRET`: secreto `whsec_...` del destino Webhook de **esta API**, distinto al webhook de ecommerce. Necesario para verificar notificaciones; no compartir ni subir a GitHub.
- `PERSONALIZED_MAT_CHECKOUT_READY=true`: habilita el inicio de Checkout solo despues de configurar y validar Stripe en test mode. En otro caso devuelve 503.

## Variable publica del frontend

- `NEXT_PUBLIC_PERSONALIZED_MAT_API_URL`: URL base publica de la API independiente (sin `/checkout` ni slash final). La app envía cantidad, promoción y revisión de precios.

**Importante:** un `npm run build` exitoso del frontend no despliega esta Lambda. Para desplegar, instalar dependencias dentro de esta carpeta con `npm install` y empaquetar `src/` + `node_modules/` + `package.json` para AWS. Comprobar configuracion TLS, CORS, rutas y URL de retorno en entorno de prueba.

## Registro y seguimiento

Stripe Checkout es el registro de los pagos. Las sesiones guardan metadata `source=melocoton_personalized_mat`, cantidad fisica de mats, promocion, unidades bonificadas, total, plazo y envío gratis; Stripe recopila email y telefono. El equipo debe consultar las ventas en Stripe y contactar a los clientes para ultimar diseño y envio. No hay sistema automatico de seguimiento ni emails propios.

La ruta `/success?session_id=...` verifica server-side si la sesion esta pagada y genera un comprobante PDF; el recibo oficial de Stripe se ofrece cuando Stripe proporciona `receipt_url`. La página `success` consulta `GET /session` de esta Lambda y no necesita una segunda clave Stripe en Amplify. La tienda normal sigue usando su propia clave y webhook.

**No activar cobros reales** sin realizar primero una compra de prueba completa, incluyendo retorno a /success y comprobacion manual de los datos en Stripe.

## Pruebas

```sh
npm test
```

## Activación de webhook de prueba

1. Subir nuevo ZIP de esta API, mantener el handler `src/index.handler`.
2. API Gateway HTTP API: crear `POST /webhook`, vinculada a la misma Lambda; no requiere CORS, pues Stripe realiza llamadas servidor a servidor. No usar un authorizer de navegador para esta ruta.
3. En Stripe **modo prueba** > Webhooks/Event destinations, crear destino HTTPS `https://0d9zytaxhf.execute-api.us-east-1.amazonaws.com/default/webhook` y seleccionar los eventos `checkout.session.completed` y `checkout.session.async_payment_succeeded`. Confirmar stage real antes de registrar URL.
4. Copiar **sin mostrarlo aquí** el signing secret `whsec_...` del destino a `PERSONALIZED_MAT_WEBHOOK_SECRET` de esta Lambda. No reutilizar el webhook secreto de la tienda normal.
5. Hacer una entrega de prueba desde Stripe y comprobar HTTP 200 en Webhooks; un evento ajeno o no pagado se ignora, firma incorrecta devuelve 400 y una cantidad/importe incoherente devuelve 500 para permitir el reintento.

**Alcance:** Stripe es el registro; el webhook verifica la notificación y escribe confirmaciones sin datos personales en CloudWatch, pero no añade automáticamente órdenes al panel administrativo, ni notifica al equipo, ni crea una lista de pedidos pendiente. Para seguimiento, revisar los pagos y metadatos en Stripe. El recibo de `/success` consulta la sesión en Stripe y no depende de que haya llegado el webhook.

## Antes de desplegar la nueva versión

1. Reutilizar **`eternancy/STRIPE_SECRET_KEY`** tal como está, sin crear otro secreto ni modificar su valor. Esto significa que Crea tu Mat utilizará la misma cuenta y el mismo modo Stripe (producción) que el checkout normal.
2. Autorizar `secretsmanager:GetSecretValue` para el rol de la Lambda personalizada sobre el ARN de `eternancy/STRIPE_SECRET_KEY`. La variable `PERSONALIZED_MAT_STRIPE_SECRET_NAME` puede omitirse.
3. Agregar ruta **GET /session** al API Gateway de esta Lambda (además de POST /quote, /checkout y /webhook). No asignar authorizer que impida la consulta SSR de Amplify; el session_id es un token de acceso no adivinable y la respuesta lleva no-store.
4. Publicar nuevo ZIP desde `bash personalized-mat-api/package-lambda.sh` y comprobar el flujo de prueba de nuevo antes de pasar a modo real.
5. Mantener `NEXT_PUBLIC_PERSONALIZED_MAT_API_URL` en Amplify y `STRIPE_SECRET_KEY` existente de la tienda normal. Eliminar `PERSONALIZED_MAT_STRIPE_SECRET_KEY` en Amplify **después** de validar el nuevo comprobante.
6. Para producción, **no cambiar el secreto compartido**: ya es Live si lo utiliza el checkout normal. Configurar un webhook Live independiente para Crea tu Mat con su propio `PERSONALIZED_MAT_WEBHOOK_SECRET` y ajustar `PERSONALIZED_MAT_SITE_ORIGIN=https://www.melocotonmove.com`. **No activar el nuevo flujo con el secreto Live hasta verificar el despliegue y la ruta GET /session.**

El runtime de AWS Lambda Node.js incluye AWS SDK v3 utilizado para leer Secrets Manager.

## Precios y despliegue

Primero subir la Lambda con los valores actuales. Probar POST /checkout con {"action":"pricing"} y comprobar que devuelve 1399-10-15-20-5-45. Después desplegar el frontend en Amplify. Comprobar 1, 4 y 5 mats y ambas modalidades. Solo entonces ajustar las variables de la función sin borrar las existentes. Si se usa un alias de versión, publicar la nueva versión y mover el alias.

Valores predeterminados si se omiten las variables. Usar solo enteros sin símbolos, comas ni espacios. Precio en pesos de 1 a 10101 para admitir hasta 99 piezas dentro del límite de ocho dígitos en centavos. Descuentos de 0 a 99, mínimo de 1 a 99 y días de 1 a 365.

```env
MAT_BASE_PRICE_MXN=1399
MAT_SINGLE_DISCOUNT=10
MAT_MSI_DISCOUNT=15
MAT_VOLUME_DISCOUNT=20
MAT_MIN_WHOLESALE_QTY=5
MAT_DELIVERY_BUSINESS_DAYS=45
```

Las sesiones v3 conservan su configuración en Stripe. Los pagos v2 se verifican con las reglas originales de $1,399 y los anteriores con las de $1,499. Para revertir precios, restaurar las variables conservando el código compatible con v3.
