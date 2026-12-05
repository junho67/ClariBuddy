import type { Row } from './types';

/** The tuner and the first-play warm-up, opened from the Drills tab. */
export const WARMUP: Row[] = [
  // Drills tab
  ["Tuning", "튜닝", "チューニング", "调音", "Afinación", "Accordage", "Stimmen"],
  ["Check your pitch", "음정 확인하기", "音程をチェック", "检查音准", "Comprueba tu afinación", "Vérifie ta justesse", "Prüf deine Tonhöhe"],
  ["First play today", "오늘 처음 불기", "今日はじめての演奏", "今天第一次吹", "Primera vez hoy", "Première fois aujourd’hui", "Heute zum ersten Mal"],
  ["Tune · Drills · Ready", "튜닝 · 연습 · 준비 완료", "チューニング・練習・準備OK", "调音 · 练习 · 准备好", "Afinar · Ejercicios · Listo", "Accorder · Exercices · Prêt", "Stimmen · Übungen · Bereit"],
  ["Ready for today", "오늘 준비 완료", "今日の準備OK", "今天已准备好", "Listo por hoy", "Prêt pour aujourd’hui", "Bereit für heute"],

  // Tuner
  ["Tuning note", "튜닝 음", "チューニングの音", "调音用的音", "Nota para afinar", "Note pour s’accorder", "Stimmton"],
  ["Open G", "오픈 G", "開放G", "空把G", "G al aire", "G à vide", "Leeres G"],
  ["Play open G with no keys down, and hold it.", "키를 하나도 누르지 말고 오픈 G를 길게 불어요.", "キーを何も押さずに開放Gを長く吹きましょう。", "不按任何键，吹空把G并保持住。", "Toca G al aire, sin pulsar ninguna llave, y mantenlo.", "Joue le G à vide, sans appuyer sur aucune clé, et tiens-le.", "Spiel das leere G, ohne eine Klappe zu drücken, und halte es."],
  ["Play high C and hold it.", "높은 C를 길게 불어요.", "高いCを長く吹きましょう。", "吹高音C并保持住。", "Toca el C agudo y mantenlo.", "Joue le C aigu et tiens-le.", "Spiel das hohe C und halte es."],
  ["A little sharp. Pull the barrel out about 1 mm, then play again.", "조금 높아요. 배럴을 1mm쯤 빼고 다시 불어 보세요.", "少し高めです。バレルを1mmほど抜いて、もう一度吹いてみましょう。", "有点偏高。把小节往外拔约1毫米，再吹一次。", "Un poco alto. Saca el barrilete 1 mm y vuelve a tocar.", "Un peu haut. Tire le baril d’environ 1 mm, puis rejoue.", "Etwas zu hoch. Zieh die Birne etwa 1 mm heraus und spiel noch einmal."],
  ["A little flat. Push the barrel in a little. Already all the way in? Play for a minute to warm the clarinet up.", "조금 낮아요. 배럴을 살짝 밀어 넣어요. 이미 끝까지 들어가 있다면 1분쯤 불어서 악기를 데워 주세요.", "少し低めです。バレルを少し押し込みましょう。もう奥まで入っていたら、1分ほど吹いて楽器を温めてください。", "有点偏低。把小节往里推一点。已经推到底了？先吹一分钟，让单簧管暖起来。", "Un poco bajo. Mete un poco el barrilete. ¿Ya está del todo dentro? Toca un minuto para calentar el clarinete.", "Un peu bas. Enfonce un peu le baril. Il est déjà au fond ? Joue une minute pour réchauffer la clarinette.", "Etwas zu tief. Schieb die Birne ein Stück hinein. Ist sie schon ganz drin? Spiel eine Minute, damit die Klarinette warm wird."],
  ["In tune! Leave the barrel where it is.", "음정이 맞아요! 배럴은 그대로 두세요.", "音程ぴったり！バレルはそのままにしておきましょう。", "音准了！小节就保持这样。", "¡Afinado! Deja el barrilete donde está.", "C’est juste ! Laisse le baril où il est.", "Stimmt genau! Lass die Birne, wo sie ist."],
  ["Hold it in tune for 2 seconds", "음정을 맞춘 채 2초 유지해요", "音程を合わせたまま2秒キープ", "保持音准2秒", "Mantenlo afinado 2 segundos", "Tiens-le juste 2 secondes", "Halte es 2 Sekunden sauber"],

  // Warm-up
  ["Step {n} of 3", "3단계 중 {n}단계", "ステップ {n}/3", "第 {n} 步，共 3 步", "Paso {n} de 3", "Étape {n} sur 3", "Schritt {n} von 3"],
  ["Tune", "튜닝", "チューニング", "调音", "Afinar", "Accorder", "Stimmen"],
  ["Long tone", "롱톤", "ロングトーン", "长音", "Nota larga", "Son filé", "Langer Ton"],
  ["Finger warm-up", "손가락 풀기", "指のウォームアップ", "活动手指", "Calentar los dedos", "Échauffement des doigts", "Fingeraufwärmen"],
  ["First, let's tune. Play open G and hold it until the water turns green.", "먼저 튜닝해요. 오픈 G를 불고 물이 초록색이 될 때까지 유지해요.", "まずはチューニング。開放Gを吹いて、水が緑になるまで伸ばしましょう。", "先来调音。吹空把G，一直保持到水变成绿色。", "Primero, a afinar. Toca G al aire y mantenlo hasta que el agua se ponga verde.", "D’abord, on s’accorde. Joue le G à vide et tiens-le jusqu’à ce que l’eau devienne verte.", "Zuerst stimmen wir. Spiel das leere G und halte es, bis das Wasser grün wird."],
  ["Now a long tone. Breathe in deep and hold {note} for 5 seconds.", "이제 롱톤이에요. 숨을 깊게 들이쉬고 {note}를 5초 동안 불어요.", "次はロングトーン。深く息を吸って、{note}を5秒伸ばしましょう。", "接下来是长音。深吸一口气，把 {note} 保持 5 秒。", "Ahora una nota larga. Respira hondo y mantén {note} 5 segundos.", "Maintenant, un son filé. Inspire profondément et tiens {note} pendant 5 secondes.", "Jetzt ein langer Ton. Atme tief ein und halte {note} 5 Sekunden lang."],
  ["Warm up your fingers: play these notes one by one.", "손가락을 풀어요. 이 음들을 하나씩 불어요.", "指をほぐしましょう。この音を一つずつ吹いてね。", "活动一下手指：把这些音一个一个吹出来。", "Calienta los dedos: toca estas notas una a una.", "Échauffe tes doigts : joue ces notes une par une.", "Wärm deine Finger auf: Spiel diese Töne nacheinander."],
  ["Play {note}", "{note}를 불어요", "{note}を吹こう", "吹 {note}", "Toca {note}", "Joue {note}", "Spiel {note}"],
  ["Nice!", "좋아요!", "いいね！", "很好！", "¡Bien!", "Bien joué !", "Super!"],
  ["Skip this step", "이 단계 건너뛰기", "このステップをスキップ", "跳过这一步", "Saltar este paso", "Passer cette étape", "Diesen Schritt überspringen"],
  ["You're ready to play!", "이제 클라리넷 불 준비가 됐어요!", "クラリネットを吹く準備ができたよ！", "可以开始吹单簧管啦！", "¡Ya puedes tocar!", "Tu es prêt à jouer !", "Du bist bereit zum Spielen!"],
  ["Tuned and warmed up. Let's make some music.", "튜닝도 몸풀기도 끝났어요. 이제 신나게 불어 봐요.", "チューニングもウォームアップも完了。さあ、演奏しよう。", "调好音、热好身了。开始演奏吧。", "Afinado y calentado. ¡A hacer música!", "Accordé et échauffé. Place à la musique !", "Gestimmt und aufgewärmt. Jetzt geht’s los mit der Musik."],
  ["Warmed up. Try the skipped steps next time.", "몸풀기 끝! 건너뛴 단계는 다음에 해 봐요.", "ウォームアップ完了！スキップしたステップは次回やってみよう。", "热身完成！跳过的步骤下次再试试。", "¡Calentamiento hecho! La próxima vez prueba los pasos que saltaste.", "Échauffement fait ! La prochaine fois, essaie les étapes passées.", "Aufgewärmt! Probier die übersprungenen Schritte nächstes Mal."],
  ["No warm-up today? That's fine. Let's play.", "오늘은 몸풀기 없이 갈까요? 괜찮아요, 바로 불어 봐요.", "今日はウォームアップなし？大丈夫、さっそく吹こう。", "今天不热身？没关系，直接开始吧。", "¿Hoy sin calentar? No pasa nada. ¡A tocar!", "Pas d’échauffement aujourd’hui ? Pas de souci, on joue !", "Heute ohne Aufwärmen? Kein Problem, los geht’s."],
  ["Start practicing", "연습 시작하기", "練習を始める", "开始练习", "Empezar a practicar", "Commencer à pratiquer", "Mit dem Üben anfangen"],
];
