# Widget Bridge

エージェントから受け取ったテキストを Even G2 のダッシュボードとグラス通知に届けます。Cloudflare Worker と D1 を共用し、設定画面から利用者ごとの書き込みトークンを発行します。要件は [2026-12-08 の実装要件](widget-bridge-plugin-brief-2026-12-08.md)を参照してください。

[Changelog](CHANGELOG.md)

## 利用者の導入

1. [Even Hub](https://evenhub.evenrealities.com/landing?package_id=com.threemintimer.widgetbridge) から Widget Bridge を入れます。Even Realities App 2.5.0 以降でグラスを接続し、プラグインのグラス通知を許可します。
2. 設定画面で **紐付けを開始** を押します。アプリがバインディングコードを保存します。設定を閉じ、再度開くと、紐付け完了後はサンプルとエージェント接続の設定が表示されます。まだ紐付け待ちなら、グラス接続と通知許可を確認して **紐付けを確認** を押します。
3. **書き込み情報をコピー** を押し、エージェントに渡します。Dashboard で表示したい場合は Widget Bridge を追加します。グラス通知は Dashboard への追加なしで使えます。

紐付け後、設定画面のサンプル形式から **テキストの Widget**、**サムネイル付き Widget**、**グラスの通知** を送信できます。Widget は Dashboard に追加し、Card の要約を開くと同じ Widget の Expanded で7項目の詳細を見られます。通知だけを試した場合は Widget の内容はそのままです。設定画面の「通知の状態」で、未配信の有無・タイトル・アプリが通知を最後に取得した時刻を確認できます。

サンプルの初期表示はサムネイル付きです。Card の要約と Expanded の詳細を設定画面で送信前に確認できます。

アプリを開くと Widget が更新されることがあります。それ以外は約15分おきに Widget を取得します。メイン画面には、サーバーが記録した最終取得時刻と、その15分後を目安にした次回更新時刻が端末の時刻で表示されます。通知も別途、約15分おきに確認します。Widget の取得が成功すると、その時点の未配信通知を消費します。取得間隔は設定画面と [エージェント接続ガイド（9言語）](docs/agent-guide.md) でも確認できます。

アカウントの紐付けを初期化する場合は、設定画面の **詳細設定 → 紐付けをリセット** を使います。現在の書き込みトークンを無効にするには、**トークンの管理** から再発行し、エージェント側も新しい値に置き換えてください。アプリの再インストールなどで設定ストレージが消えた場合は、新規に紐付けとエージェントの設定を行います。

## エージェントから書き込む

設定画面でコピーした HTTPS の `POST /v1/publish` URL と `Authorization: Bearer ...` を使います。トークンはエージェントの秘密変数で管理します。JSON は `widget` と `notification` の一方または両方を指定します。

```json
{
  "widget": {
    "title": "今日の予定",
    "items": ["次の電車 09:18", "17:00から雨"]
  },
  "notification": {
    "id": "train-2026-12-08-0918",
    "title": "運行情報",
    "description": "次の電車は09:18です。"
  }
}
```

- Widget は毎回全体を置き換えます。省略可能な見出し `title` は UTF-8 64 バイト以内です。共通表示なら従来どおり `widget.items` を使います。別々に指定する場合は `widget.card` と `widget.expanded` の両方を指定します。それぞれに `title` を指定して見出しも分けられます。Card は最大4項目、Expanded はタイトルと最大7項目です。各項目は UTF-8 512 バイト以内です。Card の項目は2行、Expanded の項目は1行まで表示されるため、先頭に要点を書きます。空の `items` で項目を消せます。
- 各ビューの `layout: "thumbnails"` に `{ "text": "要約", "image": "data:image/png;base64,<BASE64>" }` の項目を指定できます。画像は先頭4項目まで。PNG、各辺1〜100px、base64部分は最大6,144文字です（PNG 実データで最大4,608バイト）。`image` は省略可能で、PNG の base64 本体も受け付けます。Card と Expanded それぞれに指定できます。
- 通知の `id` はエージェントが発行し、1〜80文字の英数字、アンダースコア、ピリオド、コロン、ハイフンが使えます。タイトルは任意で100文字以内、必須の `description` は1〜1,000文字です。未配信はアカウントごとに1件で、新しいIDは本文が同じでも未配信通知を置き換えます。同じID・同じペイロードの再送は `duplicate` で、置き換えられた通知を復活させません。IDを再利用して内容を変えると `409 event_id_conflict` になります。IDとハッシュは発行から約48時間保持されます。
- 応答の `widgetUpdated` は表示用データを書き換えたかどうかを示します。通知は `queued`、再送なら `duplicate`、Widget のみなら `null` です。`queued` はサーバーでの受付を示します。設定画面の最終取得時刻はアプリへの応答時刻です。実機での通知表示とは別に確認できます。
- `POST /v1/publish` はトークンごとに60秒に1回までです。早く再送した場合は `429 rate_limited` になります。60秒以上待って、同じ通知IDと同じ内容で再送してください。`401` のときは設定画面の現行トークンを確認します。

[Muse などのエージェント向け Python 例](examples/publish_if_changed.py)は表示テキストのハッシュを保存し、同じ内容ならリクエストを送りません。応答を受け取れなかった場合は、同じ入力で再実行すると同じ通知IDを使います。同じ書き込み先に対して一つの状態ファイルを使います。

```sh
python3 examples/publish_if_changed.py \
  --endpoint 'https://YOUR-WORKER.workers.dev/v1/publish' \
  --state ~/.local/state/widget-bridge/train.json \
  --title '今日の予定' --item '次の電車 09:18' --item '17:00から雨'
```

`WIDGET_BRIDGE_WRITE_TOKEN` は実行環境の秘密変数に設定してください。

## 構成と保持期間

| 経路 | 処理 |
| --- | --- |
| WebView → Worker | Even SDK のストレージに、設定操作用の秘密とバインディングコードを別々に保存。設定用の秘密がトークン表示・再発行・再紐付けを認証 |
| Even アプリ → `GET /v1/widget` | バインディングコードと、通知許可時は受信者IDでアカウントを解決。最初の受信者IDをコードに紐付け、以後は同じIDを確認。受信者IDが付かない Widget 取得ではコードで振り分け。取得時刻を保存し、バックグラウンド取得時も未配信通知を消費 |
| エージェント → `POST /v1/publish` | 書き込みトークンで1アカウントを選び、最新 Widget と通知をD1へ保存。両方の指定は同じトランザクション |
| Even アプリ → `POST /v1/notifications` | 受信者IDに対応する未配信通知を最大1件返す。Widget 取得で消費済みの通知は返さない。受領IDの再送を許容し、受領した行の表示本文をその場で消去 |

受信者IDはルーティング識別子です。IDを知るクライアントは通知の取得や受領応答が可能です。バインディングコードを知るクライアントは Widget 用の文面を読めます。コードとトークンの共有先を分け、機密情報や個人情報を表示文面に載せないでください。Worker のログ収集設定は無効にし、ハッシュ化した認証情報を D1 に保持します。

通知の未受領本文は最大24時間、1アカウント1件です。時間切れの本文は Cron で消去します。受領後のIDとハッシュは最長で発行から約48時間を目安に保持し、再送時の二重配信を防ぎます。Cron は毎時、各処理最大2,000行を処理します。未紐付けの新規セットアップは7日で整理します。削除した内容は D1 Free の Time Travel により過去7日間の復元対象に含まれます。 [D1 の上限](https://developers.cloudflare.com/d1/platform/limits/)

## 無料枠の予算

Workers Free はアカウント合算で日100,000リクエスト、D1 Free は日500万行読み取り、日10万行書き込みです。Cloudflare KV の日1,000書き込みでは日1回×3,000人の時点で不足します。D1 は受信者とキューを索引で引けて、通知の登録・受領と Widget の更新をトランザクションで処理できます。 [Workers 料金](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 料金](https://developers.cloudflare.com/d1/platform/pricing/)

| 日次の仮定 | 2,000人 | 3,000人 |
| --- | ---: | ---: |
| 通知 15分ごと（96回/人） | 192,000 | 288,000 |
| Widget 15分ごと（96回/人、全員が配置） | 192,000 | 288,000 |
| エージェント書き込み（1回/人） | 2,000 | 3,000 |
| 追加取得・設定・サンプル・再試行など（平均2回/人と仮定） | 4,000 | 6,000 |
| 合計 | 390,000 | 585,000 |
| アカウント上限超過 | 290,000 | 485,000 |

定期取得だけで2,000人は384,000件/日、3,000人は576,000件/日です。上表の前提では1人あたり195件/日で、他の Worker の利用がゼロでも理論上限は512人です。Widget は復帰、再接続、設定変更などで追加取得されます。初回設定が同日に集中する場合や他の Worker の利用も、同じ予算に含めます。

Widget の取得時刻の保存で1取得あたり1行、定期取得だけで2,000人なら日192,000行、3,000人なら日288,000行が追加されます。1日1件の投稿が全件通知付きで行と索引の更新を1件15行と概算すると、投稿分との合計はそれぞれ日222,000行と333,000行です。通知の取得はイベントも受領IDもなければ書き込みません。Private 検証では Analytics の `rows_read` と `rows_written` を確認し、間隔外の取得や設定操作も含めた使用量を24時間以上測定します。

## 開発と検証

```sh
npm ci
npm test
npm run pack -- --preview
```

テストは Worker の Fetch ハンドラーに HTTP 形式のリクエストを送り、実際のマイグレーションを適用した SQLite に対して書き込み、Widget 応答、通知取得・確認応答まで検証します。プレビュー用 EHPK の宛先は予約ドメインの `widget-bridge.invalid` です。ポータル登録・実機テストにはデプロイ先を指定してパッケージを作り直します。ブラウザのライト・ダークテーマは OS の設定に追従します。

Wrangler の D1 ローカル実行環境が使える場合は、以下で HTTP 接続を確認できます。

```sh
npx wrangler d1 migrations apply DB --local
npm run dev
```

| 順序 | リクエストと確認 |
| --- | --- |
| 1 | `PUT /v1/setup` に `wbo_` と64桁のランダム16進文字を連結した Bearer を送り、`bindingCode` を受け取る |
| 2 | `GET /v1/widget?binding=<code>` に検証用の `X-EvenHub-Recipient-Id` を付けて紐付ける |
| 3 | `GET /v1/setup` に同じ設定用 Bearer を送り、`paired: true` と `writeToken` を確認する |
| 4 | 発行されたトークンで `POST /v1/publish` に Widget と通知を書き、手順2と同じ GET で Widget の更新を確認する |
| 5 | 同じ受信者IDで `POST /v1/notifications` に `{"receivedIds":[]}` を送り、通知を受け取る。次回はその `notification.id` を配列で送り、キューから消えることを確認する |

## Cloudflare デプロイ・セルフホスト

運用者が一度行います。既存のアカウントを使う場合は `wrangler whoami` で所属先を確認し、他 Worker の使用量も合算します。

```sh
npm ci
npx wrangler whoami
npx wrangler d1 create widget-bridge
cp wrangler.jsonc wrangler.production.jsonc
```

作成結果から D1 の `database_id` を `wrangler.production.jsonc` に設定します。再デプロイでは既存 D1 を再利用します。Rate Limit の namespace が同じ Cloudflare アカウントの既存 Worker と重複する場合は、一意の番号に変更してください。Wrangler にログインできない場合は接続可能な環境で `npx wrangler login` を行うか、運用者が Cloudflare の API トークンを実行環境に設定します。

```sh
npx wrangler d1 migrations apply DB --remote -c wrangler.production.jsonc
npx wrangler deploy -c wrangler.production.jsonc
curl -fsS 'https://YOUR-WORKER.workers.dev/health'
BRIDGE_URL='https://YOUR-WORKER.workers.dev' npm run pack
```

この HTTPS オリジンが WebView のネットワーク許可、Widget の GET、通知の POST に固定されます。別のセルフホスト環境を並行インストールする場合は `plugin/app.json` の `package_id` も別にします。

## Private 実機検証

実URLでパッケージ化した EHPK を Even Hub の Private ビルドとして登録・インストールします。Widget preview は Card／Expanded の表示確認に使い、通知はインストール済みビルドで確認します。 [Widgets](https://hub.evenrealities.com/docs/build/widgets) · [Notifications](https://hub.evenrealities.com/docs/build/notifications)

1. グラスを接続し、Even アプリのグラス通知全体と Widget Bridge を有効にします。グラス側の通知ポップアップも有効にします。
2. Widget を Dashboard に置かずに紐付け、設定画面のサンプル形式で **グラスの通知** を選んで1件送ります。設定画面を閉じてグラスを通常状態に戻し、通知を実際に表示することと、次のポーリングでキューが消えることを確認します。
3. Widget を追加して Card と Expanded を確認します。再度書き込み、アプリを稼働させたまま手動更新をせず、定期更新を確認します。
4. Cloudflare で Worker の総リクエスト、通知と Widget の追加取得、D1 の使用行数を測定します。実機試験中は受信者IDや通知本文をログへ記録せず、表示と集計で判定します。
