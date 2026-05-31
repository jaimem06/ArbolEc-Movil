import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG } from '../config/apiConfig';

const FEEDBACK_QUEUE_KEY = 'pending_feedback_queue';

export interface PendingFeedback {
  eventId: number | null;
  rating: number;
  comentario: string | null;
  token: string;
  savedAt: string;
}

export type FeedbackSendResult = 'sent' | 'retry' | 'drop';

async function getQueue(): Promise<PendingFeedback[]> {
  const raw = await AsyncStorage.getItem(FEEDBACK_QUEUE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as PendingFeedback[];
  } catch {
    return [];
  }
}

async function saveQueue(queue: PendingFeedback[]): Promise<void> {
  await AsyncStorage.setItem(FEEDBACK_QUEUE_KEY, JSON.stringify(queue));
}

export async function enqueueFeedback(item: PendingFeedback): Promise<void> {
  const queue = await getQueue();
  queue.push(item);
  await saveQueue(queue);
}

export async function sendFeedback(
  item: Pick<PendingFeedback, 'eventId' | 'rating' | 'comentario' | 'token'>
): Promise<FeedbackSendResult> {
  try {
    const res = await fetch(API_CONFIG.PUBLIC_EVENTS.FEEDBACK, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${item.token}`,
      },
      body: JSON.stringify({
        eventId: item.eventId,
        rating: item.rating,
        comentario: item.comentario,
      }),
    });
    if (res.status === 200 || res.status === 201 || res.status === 409) {
      return 'sent';
    }

    if (res.status >= 500) {
      return 'retry';
    }

    if (res.status >= 400) {
      return 'drop';
    }

    return 'retry';
  } catch {
    return 'retry';
  }
}

/**
 * Tries to send all queued feedback items to the backend.
 * Items that succeed are removed from the queue.
 * Items that fail (network error) remain for the next attempt.
 * Items with permanent errors (4xx) are also removed to avoid infinite retries.
 */
export async function flushFeedbackQueue(): Promise<void> {
  const queue = await getQueue();
  if (queue.length === 0) return;

  const remaining: PendingFeedback[] = [];
  for (const item of queue) {
    const result = await sendFeedback(item);
    if (result === 'retry') {
      remaining.push(item);
    }
  }

  await saveQueue(remaining);
}

export async function getPendingFeedbackCount(): Promise<number> {
  const queue = await getQueue();
  return queue.length;
}
