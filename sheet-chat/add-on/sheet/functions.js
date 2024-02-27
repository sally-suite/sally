function SALLY_ASK(input) {
  const result = chat({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'system',
        content: input,
      },
    ],
    temperature: 0.7,
  });
  return result.content;
}
