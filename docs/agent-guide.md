# Widget Bridge · Agent guide

## English

1. Install Widget Bridge. 2. Pair your glasses in settings. 3. Copy the instructions below and paste them into your own agent.

Opening the app can refresh the Dashboard widget. Otherwise, widget content is fetched about every 15 minutes. Notifications are checked about every 15 minutes. A successful widget fetch clears the pending notification.

Send widget, notification, or both. For a split widget, specify both card and expanded. Text items are strings. For thumbnails use layout: thumbnails and items with text and optional image. Use a base64 PNG data URI, up to 100 × 100 px and 6,144 base64 characters per image. Card supports 4 rows, Expanded 7, and the first 4 may have images. Send at most once per token per 60 seconds. Widget content and notifications are fetched about every 15 minutes, so a publish can take up to about 15 minutes to appear on the glasses. A new notification ID replaces the pending notification, even when the text is identical. Retry with the same ID and identical payload. For notification, id and description are required and title is optional. Either view can also set its own title.

## 简体中文

1. 安装 Widget Bridge。2. 在设置中绑定眼镜。3. 复制下面的指令并粘贴给自己的代理。

打开应用时可能会刷新小组件，其余时间约每15分钟获取一次小组件数据。通知也约每15分钟检查一次。小组件数据获取成功后会清除待发送的通知。

发送 widget、notification 或两者。分开显示时同时指定 card 和 expanded。文本项为字符串。缩略图使用 layout: thumbnails，条目含 text 和可选 image。图像使用 base64 PNG data URI，最多 100 × 100 像素，base64 部分不超过 6,144 字符。卡片 4 行，展开 7 行，各视图的前 4 行可配图。每个令牌每 60 秒最多发送一次。小组件内容和通知约每 15 分钟获取一次，因此发布后可能需要约 15 分钟才会显示在眼镜上。新通知 ID 会替换待发送通知，即使文字相同。重试时使用相同 ID 和内容。 通知必须包含 id 和 description，title 可选。每个视图也可指定自己的 title。

## 繁體中文

1. 安裝 Widget Bridge。2. 在設定中配對眼鏡。3. 複製下方指示並貼給自己的代理程式。

開啟應用程式時可能會更新小工具，其餘時間約每15分鐘擷取一次小工具資料。通知也約每15分鐘檢查一次。成功擷取小工具資料後，會清除待傳送的通知。

傳送 widget、notification 或兩者。分開顯示時同時指定 card 和 expanded。文字項目使用字串。縮圖使用 layout: thumbnails，項目含 text 和選填 image。圖片使用 base64 PNG data URI，最多 100 × 100 像素，base64 部分不超過 6,144 字元。卡片 4 行，展開 7 行，各檢視的前 4 行可配圖。每個權杖每 60 秒最多傳送一次。小工具內容與通知約每 15 分鐘擷取一次，因此發佈後可能需要約 15 分鐘才會顯示在眼鏡上。新通知 ID 會取代待傳送通知，即使文字相同。重試時使用相同 ID 和內容。 通知須含 id 和 description，title 為選填。各檢視也可設定自己的 title。

## 日本語

1. Widget Bridge を入れる。2. 設定でグラスを紐付ける。3. 下の指示文をコピーし、自分のエージェントに貼り付ける。

アプリを開くと Widget が更新されることがあります。それ以外は約15分おきに取得します。通知も約15分おきに確認します。Widget の取得が成功すると、未配信の通知は消費されます。

widget、notification、または両方を送信します。表示を分ける場合は card と expanded の両方を指定します。テキストの項目は文字列です。画像付きは layout: thumbnails と、text および任意の image を持つ項目です。画像は各辺100px以下の PNG の base64 data URI（base64部分は6,144文字以下）です。Card は4行、Expanded は7行で、各ビューの先頭4行に画像を付けられます。同じトークンからの送信は60秒に1回までです。Widget の内容と通知は約15分おきに取得されるため、送信してからグラスに表示されるまで最大で約15分かかることがあります。新しい通知IDは、本文が同じでも未配信の通知を置き換えます。再送には同じIDと同じ内容を使います。 通知は id と description が必須で、title は任意です。各ビューの title も個別に指定できます。

## Español

1. Instala Widget Bridge. 2. Vincula las gafas en ajustes. 3. Copia las instrucciones y pégalas en tu agente.

El widget puede actualizarse al abrir la app. El resto del tiempo, su contenido se consulta aproximadamente cada 15 minutos. Las notificaciones también se consultan aproximadamente cada 15 minutos. Una consulta correcta del widget elimina la notificación pendiente.

Envía widget, notification o ambos. Para vistas distintas usa card y expanded. Los elementos de texto son cadenas. Para miniaturas usa layout: thumbnails y elementos con text e image opcional. Usa PNG en data URI base64, hasta 100 × 100 px y 6.144 caracteres base64. La tarjeta admite 4 filas y la vista ampliada 7; las 4 primeras de cada vista admiten imágenes. Un envío por token cada 60 segundos. El contenido del widget y las notificaciones se consultan aproximadamente cada 15 minutos, así que una publicación puede tardar hasta unos 15 minutos en aparecer en las gafas. Un ID nuevo reemplaza la notificación pendiente incluso si el texto coincide. Reintenta con el mismo ID y contenido. La notificación requiere id y description; title es opcional. Cada vista puede definir su propio title.

## Français

1. Installez Widget Bridge. 2. Associez les lunettes dans les réglages. 3. Copiez les instructions et collez-les dans votre agent.

Le widget peut s’actualiser à l’ouverture de l’app. Sinon, son contenu est récupéré environ toutes les 15 minutes. Les notifications sont aussi vérifiées environ toutes les 15 minutes. Une récupération réussie du widget efface la notification en attente.

Envoyez widget, notification ou les deux. Pour des vues distinctes, spécifiez card et expanded. Les éléments texte sont des chaînes. Pour les vignettes, utilisez layout: thumbnails et des éléments avec text et image facultative. PNG dans une data URI base64, au plus 100 × 100 px et 6 144 caractères base64. La carte a 4 lignes et la vue agrandie 7, avec images sur les 4 premières de chaque vue. Un envoi par jeton toutes les 60 secondes. Le contenu du widget et les notifications sont récupérés environ toutes les 15 minutes. Après publication, l’affichage sur les lunettes peut donc prendre jusqu’à environ 15 minutes. Un nouvel identifiant remplace la notification en attente même si le texte est identique. Réessayez avec le même identifiant et le même contenu. La notification exige id et description; title est facultatif. Chaque vue peut avoir son propre title.

## Deutsch

1. Installiere Widget Bridge. 2. Kopple die Brille in den Einstellungen. 3. Kopiere die Anleitung und füge sie in deinen Agenten ein.

Beim Öffnen der App kann das Widget aktualisiert werden. Ansonsten werden Widget-Inhalte etwa alle 15 Minuten abgerufen. Benachrichtigungen werden ebenfalls etwa alle 15 Minuten geprüft. Ein erfolgreicher Widget-Abruf löscht die ausstehende Benachrichtigung.

Sende widget, notification oder beides. Gib card und expanded für unterschiedliche Ansichten an. Textelemente sind Zeichenketten. Verwende für Miniaturbilder layout: thumbnails mit text und optional image. PNG als Base64-Data-URI, höchstens 100 × 100 px und 6.144 Base64-Zeichen. Die Karte hat 4 Zeilen, die erweiterte Ansicht 7; die ersten 4 pro Ansicht dürfen Bilder enthalten. Ein Versand je Token und 60 Sekunden. Widget-Inhalte und Benachrichtigungen werden etwa alle 15 Minuten abgerufen. Nach dem Senden kann es daher bis zu etwa 15 Minuten dauern, bis die Inhalte auf der Brille erscheinen. Eine neue ID ersetzt die ausstehende Benachrichtigung auch bei gleichem Text. Wiederhole mit gleicher ID und gleichem Inhalt. Für die Benachrichtigung sind id und description erforderlich, title ist optional. Jede Ansicht kann einen eigenen title haben.

## Italiano

1. Installa Widget Bridge. 2. Associa gli occhiali nelle impostazioni. 3. Copia e incolla le istruzioni nel tuo agente.

Il widget può aggiornarsi all’apertura dell’app. Altrimenti, i contenuti vengono recuperati circa ogni 15 minuti. Anche le notifiche vengono controllate circa ogni 15 minuti. Il recupero del widget rimuove la notifica in attesa.

Invia widget, notification o entrambi. Per viste diverse indica card e expanded. Gli elementi testuali sono stringhe. Per le miniature usa layout: thumbnails con text e image facoltativa. PNG in data URI base64, fino a 100 × 100 px e 6.144 caratteri base64. La scheda ha 4 righe, la vista estesa 7; le prime 4 di ogni vista possono avere immagini. Un invio per token ogni 60 secondi. I contenuti del widget e le notifiche vengono recuperati circa ogni 15 minuti. Dopo l’invio possono quindi volerci fino a circa 15 minuti prima che compaiano sugli occhiali. Un nuovo ID sostituisce la notifica in attesa anche se il testo è identico. Riprova con lo stesso ID e contenuto. La notifica richiede id e description; title è facoltativo. Ogni vista può avere un proprio title.

## 한국어

1. Widget Bridge를 설치합니다. 2. 설정에서 안경을 연결합니다. 3. 아래 안내를 복사하여 내 에이전트에 붙여 넣습니다.

앱을 열면 위젯이 갱신될 수 있습니다. 그 외에는 약 15분마다 위젯 콘텐츠를 가져옵니다. 알림도 약 15분마다 확인합니다. 위젯 가져오기에 성공하면 대기 중인 알림이 지워집니다.

widget, notification 또는 둘 다 보냅니다. 화면을 나누려면 card와 expanded를 모두 지정합니다. 텍스트 항목은 문자열입니다. 썸네일은 layout: thumbnails를 지정하고 항목에 text와 선택적인 image를 넣습니다. PNG base64 data URI이며 최대 100 × 100 px, base64 부분은 6,144자입니다. 카드는 4줄, 확장 화면은 7줄까지이며 각 화면의 처음 4줄에 이미지를 추가할 수 있습니다. 토큰당 60초에 한 번 보냅니다. 위젯 콘텐츠와 알림은 약 15분마다 가져오므로 전송한 내용이 안경에 표시되기까지 최대 약 15분이 걸릴 수 있습니다. 같은 내용이라도 새 ID는 대기 중인 알림을 대체합니다. 재시도할 때는 같은 ID와 내용을 사용합니다. 알림에는 id와 description이 필수이며 title은 선택입니다. 각 화면의 title도 따로 지정할 수 있습니다.

## Request example

```text
POST https://widget-bridge.56pkggbfhh.workers.dev/v1/publish
Authorization: Bearer <WRITE_TOKEN>
Content-Type: application/json

{
  "widget": {
    "title": "Morning commute",
    "card": {
      "items": [
        "08:12 train to Central",
        "4-minute delay"
      ]
    },
    "expanded": {
      "items": [
        "08:16 estimated departure",
        "Platform 2",
        "08:38 arrival at Central"
      ]
    }
  },
  "notification": {
    "id": "commute-2026-12-08",
    "title": "Train delayed",
    "description": "Departure is now expected at 08:16."
  }
}
```
