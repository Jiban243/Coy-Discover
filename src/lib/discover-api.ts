import type {
  FeedResponse,
  MatchesResponse,
  SwipeRequest,
  SwipeResponse,
  ApiErrorResponse,
} from "@/types/discover";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...options,
    cache: "no-store",
  });

  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    let code: string | undefined;

    try {
      const body =
        await response.json() as ApiErrorResponse;

      message = body.error?.message || message;
      code = body.error?.code;
    } catch {
      // Keep the safe fallback message.
    }

    throw new ApiClientError(
      message,
      response.status,
      code
    );
  }

  return await response.json() as T;
}

export function fetchFeed(
  signal?: AbortSignal
): Promise<FeedResponse> {
  return request<FeedResponse>("/feed", {
    signal,
  });
}

export function fetchMatches(
  signal?: AbortSignal
): Promise<MatchesResponse> {
  return request<MatchesResponse>("/matches", {
    signal,
  });
}

export function submitSwipe(
  swipe: SwipeRequest
): Promise<SwipeResponse> {
  return request<SwipeResponse>("/swipe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(swipe),
  });
}
