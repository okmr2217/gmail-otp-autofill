# Gmail OTP AutoFill - セットアップ手順

GmailのメールOTPを自動取得してフォームに入力するChrome拡張機能です。

---

## ファイル構成

```
gmail-otp-autofill/
├── manifest.example.json  # 設定テンプレート（Git管理対象）
├── manifest.json          # 実際の設定（Git管理外・自分で作成）
├── background.js          # Gmail API呼び出し・OTP管理
├── content_script.js      # OTPフォームへの自動入力
├── popup.html             # ポップアップUI
├── popup.js               # ポップアップの操作ロジック
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Step 1：Google Cloud Console でOAuthクライアントを作成

### 1-1. プロジェクト作成
1. https://console.cloud.google.com/ を開く
2. 上部の「プロジェクトを選択」→「新しいプロジェクト」
3. 名前を入力（例：`gmail-otp-autofill`）→「作成」

### 1-2. Gmail API を有効化
1. 左メニュー「APIとサービス」→「ライブラリ」
2. 検索欄に「Gmail API」と入力
3. 「Gmail API」を選択→「有効にする」

### 1-3. OAuth同意画面を設定
1. 「APIとサービス」→「OAuth同意画面」
2. User Type：**外部**（個人Googleアカウントの場合）を選択→「作成」
3. アプリ名、サポートメールを入力（任意の値でOK）→「保存して次へ」
4. スコープ：「スコープを追加または削除」→
   `https://www.googleapis.com/auth/gmail.readonly` を追加
5. テストユーザー：自分のGmailアドレスを追加
6. 「保存して次へ」→「ダッシュボードに戻る」

### 1-4. OAuthクライアントIDを作成
1. 「APIとサービス」→「認証情報」
2. 「認証情報を作成」→「OAuthクライアントID」
3. アプリケーションの種類：**Chrome 拡張機能**
4. 名前：任意（例：`gmail-otp-autofill`）
5. 「作成」→ クライアントID（`xxxx.apps.googleusercontent.com`）をコピー

---

## Step 2：拡張機能にClient IDを設定

`manifest.example.json` をコピーして `manifest.json` を作成し、client_id を書き換えます：

```bash
cp manifest.example.json manifest.json
```

`manifest.json` を開き、以下の箇所を書き換えます：

```json
"oauth2": {
  "client_id": "YOUR_OAUTH_CLIENT_ID.apps.googleusercontent.com",
  ...
}
```

↓ Step 1 でコピーしたクライアントIDに置き換えてください：

```json
"oauth2": {
  "client_id": "123456789-abcdefg.apps.googleusercontent.com",
  "scopes": [
    "https://www.googleapis.com/auth/gmail.readonly"
  ]
}
```

> **注意：** `manifest.json` は `.gitignore` によりGit管理対象外です。client_id を誤ってコミット・公開しないようにするための設定です。

---

## Step 3：Chromeに拡張機能を読み込む

1. Chromeのアドレスバーに `chrome://extensions/` と入力してEnter
2. 右上の「**デベロッパーモード**」をオンにする
3. 「**パッケージ化されていない拡張機能を読み込む**」をクリック
4. `gmail-otp-autofill` フォルダを選択→「フォルダの選択」
5. 拡張機能が一覧に表示されればインストール完了

---

## Step 4：使い方

### 基本的な使い方
1. 認証コードを必要とするWebサービスでログインを開始
2. OTP入力フォームが表示されたら、Chromeツールバーの拡張機能アイコンをクリック
3. ポップアップの「**Gmailから取得**」ボタンを押す
4. 初回はGoogleの認証画面が表示されるので「許可」をクリック
5. OTPコードが表示されたら：
   - 「**アクティブなタブに自動入力**」で入力欄に自動入力
   - または「**クリップボードにコピー**」でコピーして手動で貼り付け

### 注意事項
- **直近5分以内**に届いたメールのみ対象です
- OTPは取得後**5分で自動削除**されます（セキュリティ対策）
- Gmail API の読み取り権限（`gmail.readonly`）のみ使用します
  （メール送信・削除などは一切行いません）

---

## トラブルシューティング

### 「OAuthエラー」が出る場合
- `manifest.json` の `client_id` が正しく設定されているか確認
- Google Cloud ConsoleでGmail APIが有効になっているか確認
- OAuth同意画面のテストユーザーに自分のアドレスを追加しているか確認

### 「OTPが見つかりません」と出る場合
- メールが届いてから5分以上経過していないか確認
- Gmailの受信トレイに届いているか確認（迷惑メールフォルダに入っている場合も）

### 「入力欄が見つかりません」と出る場合
- OTP入力フォームが画面上に表示された状態で実行してください
- 自動入力できない場合は「クリップボードにコピー」→ フォームをクリックして Ctrl+V で貼り付けてください
