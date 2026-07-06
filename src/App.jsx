import { useState, useEffect, useMemo } from "react";
import { Flame, Plus, Trash2, Check, Sparkles } from "lucide-react";

/* ============================================================
   ХЕЛПЕРЫ ДЛЯ ДАТ (локальный часовой пояс).
   День храним строкой 'YYYY-MM-DD' — удобно сравнивать сутки.
   ============================================================ */

// Приводим Date к ключу 'YYYY-MM-DD' по ЛОКАЛЬНОМУ времени.
function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Сегодняшний день.
function todayKey() {
  return toKey(new Date());
}

// Сдвиг ключа-даты на deltaDays (например, -1 = вчера).
// Собираем Date из чисел, а не парсим строку — иначе браузер
// трактует 'YYYY-MM-DD' как UTC и возможен сдвиг на день.
function shiftKey(key, deltaDays) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toKey(dt);
}

/* ============================================================
   ЛОГИКА СЕРИИ (DAY STREAK)

   Число серии НЕ храним отдельно — оно вычисляется из истории
   выполнений `history` (объект { 'YYYY-MM-DD': true }, где ключ
   есть, если в этот день была выполнена хотя бы одна задача).

   Плюс подхода: сброс при пропуске дня происходит АВТОМАТИЧЕСКИ.
   При каждом рендере серия пересчитывается от актуального «сегодня»,
   поэтому если наступил новый день без выполнений — значение упадёт
   само, отдельная логика сброса не нужна.
   ============================================================ */

function computeStreak(history) {
  const today = todayKey();
  const yesterday = shiftKey(today, -1);

  // Точка отсчёта:
  //  • сегодня уже есть выполненная задача  → считаем от сегодня;
  //  • сегодня пусто, но вчера была задача  → серия ещё «жива»,
  //    считаем от вчера (текущий день даётся как отсрочка);
  //  • ни сегодня, ни вчера                 → серия оборвана → 0.
  let cursor;
  if (history[today]) cursor = today;
  else if (history[yesterday]) cursor = yesterday;
  else return 0;

  // Идём в прошлое по одному дню, пока в истории нет «дыр».
  let streak = 0;
  while (history[cursor]) {
    streak += 1;
    cursor = shiftKey(cursor, -1);
  }
  return streak;
}

// Мотивирующая фраза зависит от длины серии.
function getStreakPhrase(streak) {
  if (streak <= 0) return "Выполни задачу, чтобы разжечь огонёк";
  if (streak === 1) return "Отличное начало — так держать!";
  if (streak < 4) return "Ритм набран, не сбавляй темп";
  if (streak < 7) return "Ты в ударе! Огонь разгорается";
  if (streak < 14) return "Целая неделя силы воли 💪";
  if (streak < 30) return "Две недели дисциплины — мощно!";
  if (streak < 100) return "Больше месяца подряд. Невероятно!";
  return "Легендарная серия 👑";
}

// Русская плюрализация слова «день»: 1 день, 2 дня, 5 дней.
function pluralDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "день";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "дня";
  return "дней";
}

/* ============================================================
   localStorage с защитой от ограничений среды.
   Всё завёрнуто в try/catch: если хранилище недоступно (например,
   в песочнице предпросмотра) — приложение просто работает в памяти
   и не падает. В реальном проекте данные сохраняются как обычно.
   ============================================================ */

const STORAGE_KEY = "momentum.todo.v1";

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        history:
          parsed.history && typeof parsed.history === "object"
            ? parsed.history
            : {},
      };
    }
  } catch (e) {
    /* хранилище недоступно — стартуем с чистого состояния */
  }
  return { tasks: [], history: {} };
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    /* тихо игнорируем ошибки записи */
  }
}

// Генерация id с запасным вариантом (randomUUID есть не везде).
function makeId() {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
  } catch (e) {}
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ============================================================
   ВИДЖЕТ СЕРИИ — «сигнатура» интерфейса.
   Огонёк «горит» только при активной серии, а его свечение
   мягко усиливается вместе с длиной серии.
   ============================================================ */

function StreakWidget({ streak, history }) {
  const lit = streak > 0;

  // Интенсивность свечения растёт с серией (но не бесконечно).
  const glow = Math.min(0.35 + streak * 0.05, 0.85);

  // «Угольки» за последние 7 дней — наглядная визуализация серии.
  const last7 = useMemo(() => {
    const arr = [];
    const t = todayKey();
    for (let i = 6; i >= 0; i--) {
      const key = shiftKey(t, -i);
      arr.push({ key, active: !!history[key], isToday: i === 0 });
    }
    return arr;
  }, [history]);

  return (
    <div
      className="rounded-3xl mb-5"
      style={{
        padding: "1.75rem",
        background: "rgba(255,255,255,0.045)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        boxShadow: "0 24px 60px -30px rgba(0,0,0,0.75)",
      }}
    >
      {/* Структурный «эйбрау» — говорит, что это за число */}
      <span
        style={{
          color: "#8b93a7",
          fontSize: "0.72rem",
          fontWeight: 600,
          letterSpacing: "0.22em",
          textTransform: "uppercase",
        }}
      >
        Текущая серия
      </span>

      <div className="flex items-center gap-5" style={{ marginTop: "0.9rem" }}>
        {/* Огонёк */}
        <div
          className={`flex items-center justify-center rounded-2xl ${lit ? "flame-lit" : ""}`}
          style={{
            width: "4.5rem",
            height: "4.5rem",
            flexShrink: 0,
            background: lit
              ? "linear-gradient(160deg, #fcd34d, #fb923c 45%, #f43f5e)"
              : "rgba(255,255,255,0.05)",
            boxShadow: lit ? `0 0 32px rgba(249,115,22,${glow})` : "none",
          }}
        >
          <Flame
            size={38}
            color={lit ? "#fff7ed" : "#8b93a7"}
            fill={lit ? "#fff7ed" : "none"}
            strokeWidth={1.6}
          />
        </div>

        {/* Счётчик + фраза */}
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span
              style={{
                fontFamily: "'Unbounded', system-ui, sans-serif",
                fontWeight: 800,
                fontSize: "3.4rem",
                color: "#fef3c7",
                lineHeight: 1,
              }}
            >
              {streak}
            </span>
            <span style={{ color: "#cbd2df", fontSize: "1rem", fontWeight: 500 }}>
              {pluralDays(streak)} подряд
            </span>
          </div>
          <p style={{ color: "#8b93a7", fontSize: "0.95rem", marginTop: "0.35rem" }}>
            {getStreakPhrase(streak)}
          </p>
        </div>
      </div>

      {/* Угольки последних 7 дней */}
      <div className="flex items-center gap-2" style={{ marginTop: "1.4rem" }}>
        {last7.map((d) => (
          <span
            key={d.key}
            title={d.key}
            className="rounded-full"
            style={{
              width: "0.85rem",
              height: "0.85rem",
              background: d.active
                ? "linear-gradient(160deg, #fcd34d, #fb923c)"
                : "rgba(255,255,255,0.06)",
              border: d.isToday
                ? "2px solid rgba(251,146,60,0.9)"
                : "1px solid rgba(255,255,255,0.08)",
              boxShadow: d.active ? "0 0 10px rgba(249,115,22,0.55)" : "none",
            }}
          />
        ))}
        <span style={{ color: "#5c6478", fontSize: "0.78rem", marginLeft: "0.5rem" }}>
          последние 7 дней
        </span>
      </div>
    </div>
  );
}

/* ============================================================
   КАРТОЧКА ЗАДАЧИ
   ============================================================ */

function TaskItem({ task, onToggle, onDelete }) {
  return (
    <li
      className="task-card animate-in flex items-center gap-3 rounded-2xl"
      style={{
        padding: "0.85rem 1rem",
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        opacity: task.completed ? 0.5 : 1,
        transition: "opacity .3s ease, background .2s ease",
      }}
    >
      {/* Кастомный чекбокс */}
      <button
        onClick={() => onToggle(task.id)}
        aria-label={task.completed ? "Снять отметку" : "Отметить выполнение"}
        className="flex items-center justify-center rounded-full"
        style={{
          width: "1.6rem",
          height: "1.6rem",
          flexShrink: 0,
          cursor: "pointer",
          border: task.completed ? "none" : "2px solid rgba(148,163,184,0.55)",
          background: task.completed
            ? "linear-gradient(160deg, #fbbf24, #f97316)"
            : "transparent",
          boxShadow: task.completed ? "0 0 14px rgba(249,115,22,0.45)" : "none",
          transition: "all .2s ease",
        }}
      >
        {task.completed && (
          <Check className="check-pop" size={16} color="#fff7ed" strokeWidth={3} />
        )}
      </button>

      {/* Текст задачи с анимированным зачёркиванием */}
      <span
        className="flex-1"
        style={{
          color: task.completed ? "#8b93a7" : "#e5e9f0",
          fontSize: "1rem",
          wordBreak: "break-word",
        }}
      >
        <span className={`strike ${task.completed ? "on" : ""}`}>{task.text}</span>
      </span>

      {/* Удаление */}
      <button
        onClick={() => onDelete(task.id)}
        aria-label="Удалить задачу"
        className="del-btn flex items-center justify-center rounded-lg"
        style={{
          width: "2rem",
          height: "2rem",
          flexShrink: 0,
          cursor: "pointer",
          color: "#5c6478",
          background: "transparent",
          transition: "all .2s ease",
        }}
      >
        <Trash2 size={17} />
      </button>
    </li>
  );
}

/* ============================================================
   ЗАГЛУШКА ПУСТОГО СПИСКА
   ============================================================ */

function EmptyState() {
  return (
    <div
      className="flex flex-col items-center justify-center text-center rounded-3xl"
      style={{
        padding: "3.5rem 1.5rem",
        background: "rgba(255,255,255,0.03)",
        border: "1px dashed rgba(255,255,255,0.1)",
      }}
    >
      <div
        className="flex items-center justify-center rounded-2xl"
        style={{
          width: "3.5rem",
          height: "3.5rem",
          marginBottom: "1rem",
          background: "rgba(251,146,60,0.12)",
        }}
      >
        <Sparkles size={26} color="#fbbf24" />
      </div>
      <h3 style={{ color: "#e5e9f0", fontSize: "1.15rem", fontWeight: 700 }}>
        Все дела сделаны!
      </h3>
      <p style={{ color: "#8b93a7", fontSize: "0.95rem", marginTop: "0.35rem" }}>
        Время отдыхать ✨
      </p>
    </div>
  );
}

/* ============================================================
   ГЛАВНЫЙ КОМПОНЕНТ
   ============================================================ */

export default function App() {
  // Состояние читаем из localStorage лениво (один раз при инициализации).
  const [tasks, setTasks] = useState(() => loadState().tasks);
  const [history, setHistory] = useState(() => loadState().history);
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);

  // Серия пересчитывается из истории (и при первом рендере — новый день).
  const streak = useMemo(() => computeStreak(history), [history]);
  const doneCount = tasks.filter((t) => t.completed).length;

  // Сохраняем задачи и историю при любом изменении.
  useEffect(() => {
    saveState({ tasks, history });
  }, [tasks, history]);

  // Добавление задачи (новые — сверху).
  function addTask() {
    const text = input.trim();
    if (!text) return;
    setTasks((prev) => [{ id: makeId(), text, completed: false }, ...prev]);
    setInput("");
  }

  // Отметка / снятие выполнения.
  function toggleTask(id) {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const willBeCompleted = !target.completed;

    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: willBeCompleted } : t))
    );

    // КЛЮЧЕВОЙ МОМЕНТ СЕРИИ: когда задачу ОТМЕЧАЮТ выполненной —
    // фиксируем сегодняшний день в истории (значит, за сегодня сделана
    // хотя бы одна задача). Снятие галочки историю НЕ откатывает:
    // факт «в этот день что-то было выполнено» остаётся, а значит и серия.
    if (willBeCompleted) {
      const key = todayKey();
      setHistory((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    }
  }

  function deleteTask(id) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        // Тёмная база — глубокий полуночный индиго (не чёрный),
        // тёплое свечение слева и холодное справа = «огонь в ночи».
        background:
          "radial-gradient(900px 520px at 10% -12%, rgba(251,146,60,0.16), transparent 60%)," +
          "radial-gradient(820px 540px at 94% -8%, rgba(139,92,246,0.14), transparent 55%)," +
          "linear-gradient(180deg, #0b0f1e, #0c1020 55%, #090d1a)",
        fontFamily: "'Manrope', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Локальные стили: шрифты, анимации, псевдо-элементы */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Unbounded:wght@600;700;800&display=swap');

        @keyframes fadeInUp { from { opacity:0; transform: translateY(8px);} to { opacity:1; transform:none;} }
        @keyframes pop { 0%{ transform:scale(.3); opacity:0;} 60%{ transform:scale(1.2);} 100%{ transform:scale(1); opacity:1;} }
        @keyframes flamePulse { 0%,100%{ transform:scale(1);} 50%{ transform:scale(1.06);} }

        .animate-in { animation: fadeInUp .35s ease both; }
        .check-pop  { animation: pop .3s ease both; }
        .flame-lit  { animation: flamePulse 2.6s ease-in-out infinite; }

        /* Анимированное зачёркивание — линия «прорастает» слева направо */
        .strike { position: relative; }
        .strike::after {
          content:""; position:absolute; left:0; top:56%;
          height:2px; width:0; background: currentColor; border-radius:2px;
          transition: width .35s ease;
        }
        .strike.on::after { width:100%; }

        /* Интерактив */
        .task-card:hover { background: rgba(255,255,255,0.06) !important; }
        .del-btn:hover   { color:#fb7185 !important; background: rgba(244,63,94,0.12) !important; }
        .add-btn:hover   { transform: translateY(-1px); box-shadow: 0 12px 26px -10px rgba(249,115,22,0.6); }
        .add-btn:active  { transform: translateY(0); }

        /* Доступность: видимый фокус с клавиатуры */
        button:focus-visible, input:focus-visible {
          outline: 2px solid rgba(251,146,60,0.9);
          outline-offset: 2px;
        }

        /* Уважаем настройку «меньше движения» */
        @media (prefers-reduced-motion: reduce) {
          .animate-in, .check-pop, .flame-lit { animation: none !important; }
          .strike::after { transition: none !important; }
        }
      `}</style>

      <div className="mx-auto" style={{ maxWidth: "34rem", padding: "3rem 1.25rem 4rem" }}>
        {/* ШАПКА / ЛОГОТИП */}
        <header className="mb-6">
          <div className="flex items-center gap-2" style={{ marginBottom: "0.35rem" }}>
            <Flame size={22} color="#fb923c" fill="#fb923c" />
            <h1
              style={{
                fontFamily: "'Unbounded', system-ui, sans-serif",
                fontWeight: 800,
                fontSize: "1.55rem",
                color: "#f6f8fc",
                letterSpacing: "-0.01em",
              }}
            >
              Momentum
            </h1>
          </div>
          <p style={{ color: "#8b93a7", fontSize: "0.95rem" }}>
            Держи ритм — выполняй хотя бы одну задачу каждый день
          </p>
        </header>

        {/* ВИДЖЕТ СЕРИИ (герой) */}
        <StreakWidget streak={streak} history={history} />

        {/* ФОРМА ВВОДА — без тега <form> (требование артефактов),
            добавление по Enter обрабатываем на onKeyDown */}
        <div
          className="flex items-center gap-2 rounded-2xl mb-6"
          style={{
            padding: "0.5rem",
            background: "rgba(255,255,255,0.05)",
            border: focused
              ? "1px solid rgba(251,146,60,0.55)"
              : "1px solid rgba(255,255,255,0.08)",
            boxShadow: focused ? "0 0 0 3px rgba(251,146,60,0.12)" : "none",
            transition: "all .2s ease",
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTask()}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Что нужно сделать?"
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              outline: "none",
              color: "#f1f5f9",
              fontSize: "1rem",
              padding: "0.6rem 0.75rem",
            }}
          />
          <button
            onClick={addTask}
            className="add-btn flex items-center gap-2 rounded-xl"
            style={{
              background: "linear-gradient(160deg, #fbbf24, #f97316)",
              color: "#fff7ed",
              border: "none",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: "0.95rem",
              padding: "0.6rem 1.1rem",
              whiteSpace: "nowrap",
              transition: "all .2s ease",
            }}
          >
            <Plus size={18} strokeWidth={2.5} />
            Добавить
          </button>
        </div>

        {/* СТРОКА-СЧЁТЧИК */}
        {tasks.length > 0 && (
          <div className="flex items-center justify-between mb-3" style={{ padding: "0 0.25rem" }}>
            <span style={{ color: "#cbd2df", fontSize: "0.9rem", fontWeight: 700 }}>
              Задачи
            </span>
            <span style={{ color: "#5c6478", fontSize: "0.85rem" }}>
              Выполнено {doneCount} из {tasks.length}
            </span>
          </div>
        )}

        {/* СПИСОК / ЗАГЛУШКА */}
        {tasks.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="flex flex-col gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                onToggle={toggleTask}
                onDelete={deleteTask}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
