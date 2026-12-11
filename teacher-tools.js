/* Classroom prep only. The device model receives what the teacher types here. */
(() => {
  const tasks = {
    lesson: 'Draft a timed lesson with a warm-up, teacher modelling, pair practice and an exit ticket.',
    quiz: 'Draft five short questions with a separate answer key. Include two speaking questions.',
    activity: 'Draft a low-prep classroom game with simple rules, an example round and a quieter alternative.',
    homework: 'Draft a short family-friendly homework note. Include the instructions and expected time. Avoid inventing a due date.'
  };

  function prompt({ task, topic, level, minutes }) {
    if (!Object.hasOwn(tasks, task) || !topic.trim()) throw new Error('Add a lesson topic first.');
    const duration = Math.max(5, Math.min(90, Number(minutes) || 20));
    return `Help a teacher of English as a foreign language. ${tasks[task]}\nTopic: ${topic.trim().slice(0, 280)}\nLearner level: ${level}\nTime budget: ${duration} minutes.\nUse age-appropriate, plain English. Keep the draft under 400 words. Do not use real student names or ask for personal information.`;
  }

  async function draft(instructions, signal, progress) {
    const model = globalThis.LanguageModel;
    if (!model?.create) throw new Error('On-device AI needs a supported desktop version of Chrome. You can still copy the prepared prompt.');
    const options = { expectedInputs: [{type:'text',languages:['en']}], expectedOutputs: [{type:'text',languages:['en']}] };
    if (await model.availability(options) === 'unavailable') throw new Error('On-device AI is unavailable on this device. You can still copy the prepared prompt.');
    const session = await model.create({ ...options, signal, monitor(monitor) {
      monitor.addEventListener('downloadprogress', event => progress(`Downloading the on-device model: ${Math.round(event.loaded * 100)}%`));
    }});
    try {
      progress('Writing a draft…');
      return String(await session.prompt(instructions, {signal})).trim();
    } finally { session.destroy(); }
  }

  window.SkyTeacherTools = { prompt, draft };
})();
