# 猫パンチ！！ Phase 1: CORE PUNCH

承認済み制作パックに基づく Phase 1 の独立実装。Vanilla JavaScript / Canvas 2D、外部ライブラリ不要。

## 起動
- ZIPの中身をリポジトリのルートへ配置し、GitHub Pagesでmain / rootを公開。
- ローカルでは `python -m http.server 8000` で起動し、ブラウザで `http://localhost:8000/` を開く。
- 付属の単一HTML版（別ファイル）は直接ブラウザで開ける。オフラインで遊べる。

## Phase 1の範囲
- 3×3、5×5、7×7、10×10。固定斜め上俯瞰を近似する遠近投影。盤面の表示と入力の座標を共有。
- 通常ネズミの個体ID、出現、待機、攻撃予告・攻撃時刻の内部状態、退場、被弾退場。投擲描画とHPはPhase 2。
- タップ／マウスクリック、交互に伸びる左右の前足、承認素材の肉球発光と補助粒子、100点/匹、60秒のスコアアタック、結果、再挑戦。
- 制限時間、出現間隔、同時出現数等は `engine.mjs` のLEVELS/RULESで暫定調整可能。
- Firebase通信なし。ランキング、観戦、ポータル連携はPhase 5。チェイン・特殊対象・HP・ボス・音は後続Phase。

## 素材
`assets/` は納品パックの原画から切り出したWebP。絵文字・簡易キャラによる代用なし。
`prepare_assets.py` は元ZIPを展開したディレクトリを引数に指定して再加工可能（Pillow、numpy、scipyが必要）。元画像は変更せず、加工後は別ディレクトリに出力する。元ZIPは別途保管。
通常ネズミ原画02が欠品しているため、承認済み通常戦マスタービジュアルのネズミを暫定切り出し。被弾は同じ画像のアニメーション。完全な差分素材へ後日交換する。
背景は承認フィールドの切り出しと通常戦の草地テクスチャ、独立した穴・フェンス・花から構成。マスタービジュアルの遠近感とキャラクターは再利用したが、絵画的な地形や精密な光の表現には追加調整が必要。
パンチの前足は遠い穴への過度な伸長を避けて最大リーチを制限し、ヒット地点の光は別レイヤーに描画する。タイトルはロゴとゲーム背景を用いたPhase 1用仮画面。正式タイトル画像の茶トラ修正はPhase 4。

## 検証
`node --test tests/engine.test.mjs` （Node.js 22で11件成功）。
`TEST_RESULTS.txt` に結果を収録。単一HTML版をChromiumに直接読み込ませたブラウザテストで4画面サイズ×4難度（16通り）、タッチ／マウス入力、加点、タイマー終了（時刻注入）、結果・戻る操作を検証。実機Safari、実機Android、60秒実時間連続プレイ、GitHub Pages上での配信は未検証。

## GitHub
連携アカウントのリポジトリ一覧を確認したが、猫パンチ専用リポジトリが未確認。新規リポジトリ作成機能が利用できないため、コミット・push・Pages公開は未実施。既存のにゃんシリーズのリポジトリは変更していない。

## Phase 2.2.1: INFINITE FEVER CHAIN
フィーバー中のみ接触即時攻撃・掃引、ストローク内の既存倍率段階（遡及なし）、累積撃破数と節目/終了演出、得点文字の不透明度0.5倍。通常ルール・発動条件・持続時間・光の演出・BGMを維持。

## Phase 2.2.2: FEVER LIGHT BALANCE
フィーバー中の個別得点文字と節目文字の生成を停止（通常時CANDY SCORE BURSTは維持）。確定得点のみをセッション集計し、終了時に800msのFEVER TOTAL BURSTを表示。GVS式の動的光量予算で広域白色ブルームを優先調整、色付きリングと粒子・ハンマー・流体リボンを維持。得点倍率・操作・バランス変更なし。Firebase追加通信なし。

## Phase 3: BOSS BATTLE
タイトルで通常 / ボス戦を選択。`boss.mjs` の BOSS にHP・陣形・時間・回復補正・バーサク頻度を集約。既存 SurvivalGame を継承し120秒制、確定ネズミ撃破からのみボスダメージ。陣形・予兆・攻撃チャンス、フィーバー割込、専用BGM、4ボスの承認済み通常/怒り素材を追加。通常モードの60秒・既存モジュールは維持。初期HPは模擬操作による討伐時間を基に調整。`node --test tests/*.test.mjs`、`node tests/boss-sim.mjs`、`python tests/boss_browser.py`。詳細は PHASE3_IMPLEMENTATION_REPORT.md。

## Phase 3: THEME MUSIC UPDATE
タイトル「こねこパレード」、通常・ボス戦共通「にゃんにゃんねこパンチ！」、既存FEVER専用BGMの3系統。`bgm.mjs` のライブラリで追加可能。AAC 192kbps / 48kHz stereo、ループ、0.55〜0.65秒クロスフェード、FEVER時は戦闘曲を一時停止し終了時に再開。初回ジェスチャーで解除。BGM/SE音量・全体ミュートは端末localStorage。ボス専用の旧合成BGMは停止。Firebase追加通信なし。

音源は配信・登録時の容量制限対策として各6個の `.bin` に分割し、初回ロードで元のM4Aと同一のバイト列を復元する。タイトルを先読みし、最初の操作で戦闘曲も先読み。ロード完了まで既存曲を保持し、失敗時は次の操作で間隔を空けて再試行。将来は `chunks` を省略した直接URLも指定可能。

## FEVER BGM OVERLAY
フィーバー中も戦闘曲を停止しない。戦闘曲を通常比85%、既存フィーバー音を従来比65%で重ね、終了時は戦闘曲の音量だけ復帰。`bgm.mjs` の `FEVER_MIX` で調整。音源・ゲーム性・SEは維持。

## FEVER MIX FIX 2
フィーバー時も戦闘曲の再生状態と音量を変更しない。専用音のみ従来比40%で重ねる。バージョン付きJSでキャッシュ対策。詳細は FEVER_MIX_FIX_2_REPORT.md。

## Phase 3.1: BOSS ENDURANCE UPDATE
ボス戦180秒、フィーバー対ボス補正10/8/5/3%、単一の3段階HPゲージ・残像・段階突破。通常ダメージ、BGM、陣形、得点・フィーバー仕様は維持。詳細は PHASE31_IMPLEMENTATION_REPORT.md。

## Phase 3.2: FORMATION BATTLE
ボス戦は開始から陣形サイクル。予兆→妨害/チャンス→次の予兆。FEVER終了後も即予兆。8種類の陣形と難易度別重み、回復保証・黄金枠、調整値を boss.mjs に集約。詳細 PHASE32_IMPLEMENTATION_REPORT.md。

## Phase 3.3 FEVER RESISTANCE
ボス戦専用のフィーバー持続時間とゲージ蓄積倍率を `boss.mjs` で調整（6/5/4/3秒、70/60/50/40%）。通常8秒・100%は維持。詳細は PHASE33_IMPLEMENTATION_REPORT.md。

## Phase 3.3.1 BOSS PRESSURE
ボスの防御陣形抽選のみ調整。ふつう40/50%、むずかしい60/70%、魔王80/90%（通常/バーサク）。びぎにゃーは現行割合が目標を上回るため変更保留。調整は `boss.mjs` の pressure 設定。連続上限を含む抽選実測と検証は `PHASE331_IMPLEMENTATION_REPORT.md`。

## Phase 3.4 STARLIGHT OVERDRIVE
フィーバーの発光形状・動的光量制御、ボス勝敗ポップ、バーサーク警告を追加。戦闘エンジンと音源は維持。詳細は `PHASE34_IMPLEMENTATION_REPORT.md`。

## Phase 3.4.1 DEMON SURVIVAL
魔王ボス戦限定で陣形ごとに回復にゃんこ2〜3匹を保証（各50%）。補充・HP依存追加救済なし。調整は `boss.mjs` の `BOSS.demon.formationHeal`。検証詳細は `PHASE341_IMPLEMENTATION_REPORT.md`。

## Phase 3.4.2 DEMON BALANCE UPDATE
魔王ボス戦の投擲枠間隔を350msから402.5msへ延長。回復出現保証と他難易度を維持。調整値は `BOSS.demon.throwIntervalMultiplier`。検証は `PHASE342_IMPLEMENTATION_REPORT.md`。

## Phase 3.4.3 DEMON RECOVERY FORMATION
魔王専用の回復特化X字陣形。4方向各25%、回復領域20匹。基本15%＋履歴補正（上限45%）、市松・縞同士と回復陣形の連続禁止。通常陣形2〜3匹、投擲間隔1.15倍は維持。調整値は `BOSS.demon.recoveryFormation`、検証は `PHASE343_IMPLEMENTATION_REPORT.md`。

## Phase 3.4.4 DEMON REBALANCE
魔王ボス戦限定でドングリ15→7.5HP、被弾無敵400→500ms。投擲・衝突演出は維持。回復特化Xの20匹は陣形終了まで残り、一度取得すると再出現しない。通常陣形は2〜3匹のまま。詳細は `PHASE344_IMPLEMENTATION_REPORT.md`。

## Phase 3.4.5 FEVER DURATION TUNING
全難易度・通常/ボス戦のフィーバー時間を15%短縮。通常6.8秒、ボス5.1/4.25/3.4/2.55秒。既存戦闘パラメーターと終了処理を維持。検証は `PHASE345_IMPLEMENTATION_REPORT.md`。
