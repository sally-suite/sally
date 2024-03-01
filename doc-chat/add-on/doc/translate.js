function translateText(text, sourceLanguage, targetLanguage) {
  var translatedText = LanguageApp.translate(
    text,
    sourceLanguage,
    targetLanguage
  );
  return translatedText;
}

function translateDocByGoogle(sourceLanguage, targetLanguage, mode) {
  const text = getSelectedText();
  const result = translateText(text, sourceLanguage, targetLanguage);
  return result;
}
const transDocPrompt = `
I need you to translate input text to {{targetLanguage}} in a {{style}} style,output new text.

Input:
\`\`\`
{{text}}
\`\`\`

`;
function buildTransLateDocMessages(sourceLanguage, targetLanguage, style) {
  const text = getSelectedText();
  const prompt = _template(transDocPrompt, {
    sourceLanguage,
    targetLanguage,
    style,
    text,
  });
  const context = {
    role: 'system',
    content: prompt,
  };

  return [context];
}

function translateDocByGpt(sourceLanguage, targetLanguage, mode, style) {
  const messages = buildTransLateDocMessages(
    sourceLanguage,
    targetLanguage,
    style
  );
  const result = chat({
    messages,
    temperature: 0,
  });

  return result;
}
