# Phase 3.4.2 DEMON BALANCE UPDATE
基準 main 38b3405。魔王ボス戦だけ BOSS.demon.throwIntervalMultiplier=1.15。SurvivalGame.throwIntervalMs は既存 fireGap を返し、BossGame が設定倍率を一度だけ乗算。投擲後とフィーバー終了時の次回投擲枠に同じ値を適用する。
350ms→402.5ms（全体の最短投擲間隔）。初回開始猶予5000ms、各ネズミの準備時間2500〜4000ms、投擲期限、飛行280ms、被ダメージ15、無敵400ms、既存回復25HP・毎陣形2〜3匹、その他の戦闘設定は変更なし。投擲枠に間に合わない個体の退避規則も維持。
同一乱数シード12件、各45秒・無入力、被弾無効の比較：投擲1004→938回、イベント間隔最小350→402.5ms、平均481.82→515.03ms。準備時間・個体の投擲期限・盤面状況に左右されるため、実際の投擲回数は理論上の連続最大頻度と異なる。
Node 146/146（既存140＋新規6）。全4難易度の通常・ボス戦の投擲枠、初回猶予、飛行時間、被ダメージ、実陣形中の投擲間隔、バーサク、フィーバー後、終了・再挑戦、回復の既存テスト。Chromium 3/3 スマホ縦横・PC、既存 demon_survival_browser.py で奥の回復にゃんこを実タップし25回復、フィーバー後の回復保証。ブラウザは個体・時刻を制御した検証。実機の生存時間・攻略感・長時間FPS・聴感は未評価。
将来拡張ポイント（既存構造を活用）：BOSSの難易度設定、BossGameのcfg.duration、bossGaugeとclaimのbossStageBreakイベント（同一段階では重複発火しない）、beginWarning/planの陣形生成、LEVELSから生成する難易度ボタンと#modes。新規モード・選択肢・解放・記録を実装しない。現時点のgame.mjsでは討伐の永続記録・共通ID・ランキング送信は未実装であり、将来の解放判定には別フェーズが必要。既存の音量保存と連携規格文書を維持。本番DB変更なし。
変更ファイル: survival.mjs, boss.mjs, game.mjs と boss-fx.mjs の import URL, index.html の版表記と entry URL, tests/demon-balance.test.mjs。素材、演出・音源、陣形抽選は変更なし。未公開企画の詳細仕様はリポジトリへ掲載しない。
