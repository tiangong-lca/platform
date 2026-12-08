export type AppFeedbackLevel = 'info' | 'success' | 'warning' | 'error';

export type AppFeedbackHandler = (level: AppFeedbackLevel, content: string) => void;

let activeFeedbackHandler: AppFeedbackHandler | null = null;

export function registerAppFeedbackHandler(handler: AppFeedbackHandler | null): void {
  activeFeedbackHandler = handler;
}

export function notifyAppFeedback(level: AppFeedbackLevel, content: string): void {
  activeFeedbackHandler?.(level, content);
}
