let activeThreadId = null;

export function setActiveChatThreadId(threadId) {
  activeThreadId = threadId ? String(threadId) : null;
}

export function getActiveChatThreadId() {
  return activeThreadId;
}
