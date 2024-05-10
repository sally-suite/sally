function getAgents({ email, type }) {
  const response = fetch(`${SHEET_CHAT_BASE_URL}/api/agent/get_agents`, {
    body: JSON.stringify({
      email,
      type,
    }),
  });
  return response;
}

function getAgent(id) {
  const response = fetch(`${SHEET_CHAT_BASE_URL}/api/agent/get_agent`, {
    body: JSON.stringify({ id }),
  });
  return response;
}

function addAgent(agent = {}) {
  const response = fetch(`${SHEET_CHAT_BASE_URL}/api/agent/add_agent`, {
    body: JSON.stringify(agent),
  });
  return response;
}

function updateAgent(agent = {}) {
  const response = fetch(`${SHEET_CHAT_BASE_URL}/api/agent/update_agent`, {
    body: JSON.stringify(agent),
  });
  return response;
}
