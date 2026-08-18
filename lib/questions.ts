// Question bank for the Junior Full Stack Developer (React.js, Next.js & TypeScript) assessment.
// Edit freely — everything the UI renders is derived from this file.

export type MCQQuestion = {
  id: string;
  prompt: string;
  options: string[];
  // index of the correct option — used only for auto-scoring the MCQ section
  answerIndex: number;
};

export type OpenQuestion = {
  id: string;
  prompt: string;
  helper?: string;
};

export const MCQ_QUESTIONS: MCQQuestion[] = [
  {
    id: 'mcq1',
    prompt: 'In plain JavaScript, what does `===` check that `==` does not?',
    options: [
      'Nothing, they are identical',
      'Type as well as value (no implicit type coercion)',
      'Only reference equality for objects',
      'Whether the variable is declared with `const`'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq2',
    prompt: 'Which CSS property would you use to create a responsive grid layout with three equal columns?',
    options: [
      'display: flex; flex-direction: column;',
      'display: grid; grid-template-columns: repeat(3, 1fr);',
      'display: block; columns: 3;',
      'position: absolute; width: 33%;'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq3',
    prompt: 'In React, what is the primary purpose of the `useEffect` hook?',
    options: [
      'To create reusable CSS classes',
      'To perform side effects (data fetching, subscriptions, DOM updates) after render',
      'To define a component\u2019s prop types',
      'To style a component conditionally'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq4',
    prompt: 'In Next.js (App Router), where would you put a file to define the UI for the route `/jobs`?',
    options: [
      'pages/jobs.js only',
      'app/jobs/page.tsx',
      'components/jobs.tsx',
      'public/jobs.html'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq5',
    prompt: 'What does TypeScript add on top of JavaScript?',
    options: [
      'A completely new runtime that replaces Node.js',
      'Static typing that is checked at compile time',
      'Automatic UI styling',
      'A built-in database ORM'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq6',
    prompt: 'Which HTTP method would you typically use to update an existing record via a REST API?',
    options: ['GET', 'POST (only)', 'PUT or PATCH', 'DELETE'],
    answerIndex: 2
  },
  {
    id: 'mcq7',
    prompt: 'In PostgreSQL, which statement correctly retrieves all columns from a table named `bookings`?',
    options: [
      'FETCH ALL FROM bookings;',
      'SELECT * FROM bookings;',
      'GET bookings.*;',
      'SHOW bookings;'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq8',
    prompt: 'What is the main advantage of Tailwind CSS\u2019s utility-first approach?',
    options: [
      'It removes the need to write any HTML',
      'It lets you style elements directly in markup without writing separate CSS files for every component',
      'It automatically generates a backend API',
      'It replaces JavaScript entirely'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq9',
    prompt: 'In Git, what does `git rebase` do differently from `git merge`?',
    options: [
      'It deletes the branch history',
      'It rewrites commit history by moving/replaying commits onto another base, producing a linear history',
      'It is only used for renaming branches',
      'It uploads code directly to production'
    ],
    answerIndex: 1
  },
  {
    id: 'mcq10',
    prompt: 'Which of these best describes a JavaScript Promise?',
    options: [
      'A synchronous function that blocks execution until it finishes',
      'An object representing the eventual completion (or failure) of an asynchronous operation',
      'A CSS animation keyframe',
      'A type of SQL transaction'
    ],
    answerIndex: 1
  }
];

// Answered via webcam video recording — evaluates communication + technical depth.
export const VIDEO_QUESTION: OpenQuestion = {
  id: 'video1',
  prompt:
    'Explain, in your own words, how you would connect a React/Next.js frontend to a PostgreSQL-backed REST API to display a list of bookings, and how you would handle a loading and an error state.',
  helper:
    'Speak clearly and explain your reasoning as if walking a teammate through your approach. Aim for 2\u20134 minutes.'
};

// Answered via audio-only recording.
export const AUDIO_QUESTION: OpenQuestion = {
  id: 'audio1',
  prompt:
    'Describe a bug you personally debugged in a project (yours or a demo project) \u2014 what was broken, how you found the cause, and how you fixed it.',
  helper: 'Aim for 1\u20132 minutes. No script \u2014 speak naturally.'
};
