"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Heart,
  X,
  Compass,
  RefreshCw,
  ArrowLeft,
  LoaderCircle,
} from "lucide-react";

import type {
  PublicProfile,
  PublicMatch,
  SwipeAction,
} from "@/types/discover";

import {
  fetchFeed,
  fetchMatches,
  submitSwipe,
  ApiClientError,
} from "@/lib/discover-api";

import { SwipeCard } from "./swipe-card";
import { MatchesView } from "./matches-view";
import { MatchCelebration } from "./match-celebration";

interface DiscoverData {
  profiles: PublicProfile[];
  matches: PublicMatch[];
}

type View = "feed" | "matches";

export function DiscoverExperience() {
  const [data, setData] =
    useState<DiscoverData | null>(null);

  const [view, setView] =
    useState<View>("feed");

  const [celebration, setCelebration] =
    useState<PublicMatch | null>(null);

  const [busy, setBusy] = useState(false);

  const [exitAction, setExitAction] =
    useState<SwipeAction | null>(null);

  const [loadError, setLoadError] =
    useState<string | null>(null);

  const [swipeError, setSwipeError] =
    useState<string | null>(null);

  const [retryAction, setRetryAction] =
    useState<SwipeAction | null>(null);

  const [revision, setRevision] = useState(0);

  const swipeLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const [feed, matches] = await Promise.all([
          fetchFeed(controller.signal),
          fetchMatches(controller.signal),
        ]);

        if (!controller.signal.aborted) {
          setData({
            profiles: feed.profiles,
            matches: matches.matches,
          });

          setLoadError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load Discover."
          );
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [revision]);

  function reload() {
    if (swipeLock.current) return;

    setData(null);
    setLoadError(null);
    setSwipeError(null);
    setRetryAction(null);
    setRevision(value => value + 1);
  }

  function openView(nextView: View) {
    if (swipeLock.current) return;

    setCelebration(null);
    setView(nextView);
    reload();
  }

  async function handleSwipe(
    action: SwipeAction
  ) {
    const profile = data?.profiles[0];

    if (
      !profile ||
      swipeLock.current ||
      (retryAction && retryAction !== action)
    ) {
      return;
    }

    swipeLock.current = true;

    setBusy(true);
    setSwipeError(null);

    let refreshRequired = false;

    try {
      const response = await submitSwipe({
        profileId: profile.id,
        action,
      });

      // Animate only after the backend confirms the swipe.
      if (!window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches) {
        setExitAction(action);

        await new Promise<void>(resolve => {
          window.setTimeout(resolve, 240);
        });
      }

      setData(previous => {
        if (!previous) return previous;

        const matches =
          response.matched &&
          !previous.matches.some(
            match => match.id === response.match.id
          )
            ? [response.match, ...previous.matches]
            : previous.matches;

        return {
          profiles: previous.profiles.filter(
            item => item.id !== profile.id
          ),
          matches,
        };
      });

      setRetryAction(null);

      if (response.matched) {
        setCelebration(response.match);
      }
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        (error.status === 409 || error.status === 404)
      ) {
        refreshRequired = true;
      } else {
        // The request may have reached the server.
        // Retrying the same action is safe.
        setRetryAction(action);

        setSwipeError(
          "Could not confirm your swipe. Retry the same action."
        );
      }
    } finally {
      swipeLock.current = false;
      setExitAction(null);
      setBusy(false);

      if (refreshRequired) {
        reload();
      }
    }
  }

  if (celebration) {
    return (
      <MatchCelebration
        match={celebration}
        onContinue={() => openView("feed")}
        onViewMatches={() => openView("matches")}
      />
    );
  }

  const currentProfile = data?.profiles[0];

  return (
    <div className="discover-page">
      <header className="discover-header">
        <div>
          <span className="eyebrow">
            MEET SOMEONE NEW
          </span>

          <h1>
            {view === "feed"
              ? "Discover"
              : "Matches"}
            <span className="heading-dot">.</span>
          </h1>
        </div>

        <button
          className="header-button"
          disabled={busy}
          onClick={() =>
            openView(
              view === "feed" ? "matches" : "feed"
            )
          }
        >
          {view === "feed" ? (
            <>
              <Heart size={17} />
              Matches
              {data && (
                <span className="match-count">
                  {data.matches.length}
                </span>
              )}
            </>
          ) : (
            <>
              <ArrowLeft size={17} />
              Discover
            </>
          )}
        </button>
      </header>

      <p className="discover-subtitle">
        {view === "feed"
          ? "A little curiosity can go a long way."
          : "The feeling is mutual."}
      </p>

      {loadError ? (
        <section className="empty-state" role="alert">
          <div className="state-icon peach">
            <RefreshCw size={36} />
          </div>

          <h2>Couldn&apos;t load Discover</h2>
          <p>{loadError}</p>

          <button
            className="primary-button"
            onClick={reload}
          >
            Try again
          </button>
        </section>
      ) : !data ? (
        <section
          className="loading-state"
          role="status"
        >
          <LoaderCircle
            size={38}
            className="loading-spinner"
          />
          <p>Finding new connections...</p>
        </section>
      ) : view === "matches" ? (
        <MatchesView
          matches={data.matches}
          onDiscover={() => openView("feed")}
        />
      ) : !currentProfile ? (
        <section className="empty-state">
          <div className="state-icon lavender">
            <Compass size={44} />
          </div>

          <h2>You&apos;re all caught up!</h2>

          <p>
            You&apos;ve discovered everyone available.
            Previously swiped profiles won&apos;t appear again.
          </p>

          <button
            className="primary-button"
            onClick={() => openView("matches")}
          >
            View matches
          </button>

          <button
            className="secondary-button"
            onClick={reload}
          >
            Check again
          </button>
        </section>
      ) : (
        <>
          <div className="feed-meta">
            <span>
              {data.profiles.length}{" "}
              {data.profiles.length === 1 ? "profile" : "profiles"} remaining
            </span>

            <span className="privacy-label">
              Mutual interest only
            </span>
          </div>

          <SwipeCard
            key={currentProfile.id}
            profile={currentProfile}
            disabled={busy || retryAction !== null}
            exitAction={exitAction}
            onSwipe={action => void handleSwipe(action)}
          />

          {swipeError && (
            <div
              className="error-message"
              role="alert"
            >
              {swipeError}

              <button
                disabled={busy}
                onClick={reload}
              >
                Refresh feed
              </button>
            </div>
          )}

          <div
            className="swipe-actions"
            aria-label="Profile actions"
          >
            <button
              className="swipe-control pass-control"
              aria-label={`Pass on ${currentProfile.name}`}
              disabled={
                busy ||
                retryAction === "like"
              }
              onClick={() => void handleSwipe("pass")}
            >
              <X size={30} strokeWidth={2.5} />
              <span>Pass</span>
            </button>

            <button
              className="swipe-control like-control"
              aria-label={`Like ${currentProfile.name}`}
              disabled={
                busy ||
                retryAction === "pass"
              }
              onClick={() => void handleSwipe("like")}
            >
              <Heart
                size={29}
                strokeWidth={2.3}
                fill="currentColor"
              />
              <span>Like</span>
            </button>
          </div>

          <p
            className="swipe-hint"
            role="status"
          >
            {busy
              ? "Saving your choice..."
              : retryAction
                ? `Retry ${retryAction} to confirm your choice.`
                : "Swipe left to pass, right to like. It's only a match when it's mutual."}
          </p>
        </>
      )}
    </div>
  );
}
