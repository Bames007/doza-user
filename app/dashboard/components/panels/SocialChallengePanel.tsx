// app/dashboard/components/panels/SocialChallengesPanel.tsx
"use client";

import { useEffect, useState } from "react";
import { useUser } from "@/app/dashboard/hooks/useProfile";
import { useDashboard } from "../../DashboardContext";
import { useChallenges } from "../../hooks/useChallenge";
import { useChallengeMutations } from "../../hooks/useChallengeMutations";
import { ChallengeHeader } from "../subcomponents/socialchallenges/ChallengeHeader";
import { ChallengeStats } from "../subcomponents/socialchallenges/ChallengeStats";
import { ChallengeLeaderboard } from "../subcomponents/socialchallenges/ChallengeLeaderboard";
import { ChallengeToolbar } from "../subcomponents/socialchallenges/ChallengeToolbar";
import { ChallengeSearch } from "../subcomponents/socialchallenges/ChallengeSearch";
import { ChallengeGrid } from "../subcomponents/socialchallenges/ChallengeGrid";
import { CreateChallengeModal } from "../subcomponents/socialchallenges/CreateChallengeModal";
import { JoinCodeModal } from "../subcomponents/socialchallenges/JoinCodeModal";
import { ChallengeDetail } from "../subcomponents/socialchallenges/ChallengeDetail";
import { HelpCarousel } from "../subcomponents/socialchallenges/HelpCarousel";
import { EmptyState } from "../subcomponents/socialchallenges/EmptyState";
import { RequestCard } from "../subcomponents/socialchallenges/RequestCard";
import { FloatingTrophy } from "../subcomponents/socialchallenges/FloatingTrophy";
import { Globe, Users, UserPlus } from "lucide-react";
import { cn } from "@/app/utils/utils";
import { poppins } from "@/app/constants";

export default function SocialChallengesPanel() {
  const { user, isLoading: userLoading } = useUser();
  const { setActivePanel } = useDashboard();

  const {
    activeTab,
    setActiveTab,
    search,
    setSearch,
    selectedActivity,
    setSelectedActivity,
    monthFilter,
    setMonthFilter,
    showCreateModal,
    setShowCreateModal,
    showJoinCodeModal,
    setShowJoinCodeModal,
    showHelp,
    setShowHelp,
    selectedChallenge,
    setSelectedChallenge,
    myChallenges,
    discoverChallenges,
    pendingRequests,
    filteredChallenges,
    userStats,
    leaderboard,
    isLoading,
    refetchLeaderboard,
  } = useChallenges(user);

  const {
    joinCode,
    setJoinCode,
    handleCreateChallenge,
    handleJoin,
    handleJoinByCode,
    handleLeave,
    handleApprove,
    handleProgressUpdate,
    handleAddComment,
  } = useChallengeMutations(user);

  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  useEffect(() => {
    if (!userLoading && !isLoading) setHasLoadedOnce(true);
  }, [userLoading, isLoading]);

  // ✅ FIX: flat arrays — spread of `myChallenges.ongoing` was spreading
  // `undefined` (myChallenges is a flat Challenge[]), which threw and
  // stopped the effect. That's why the Start button never appeared
  // after joining.
  useEffect(() => {
    if (!selectedChallenge || !user) return;

    const all = [...myChallenges, ...discoverChallenges];
    const live = all.find((c) => c.id === selectedChallenge.id);
    if (!live) return;

    const prevP = selectedChallenge.participants?.[user.id];
    const liveP = live.participants?.[user.id];

    const changed =
      !!prevP !== !!liveP ||
      (prevP?.progress ?? 0) !== (liveP?.progress ?? 0) ||
      (prevP?.completed ?? false) !== (liveP?.completed ?? false);

    if (changed) setSelectedChallenge(live);
  }, [
    myChallenges,
    discoverChallenges,
    selectedChallenge,
    user,
    setSelectedChallenge,
  ]);

  if (userLoading || (isLoading && !hasLoadedOnce)) {
    return <ChallengesSkeletonLoader />;
  }

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 min-h-screen pt-12 text-center text-slate-600 font-semibold text-sm">
        We were unable to load your profile information. Please check your
        network connection and try again.
      </div>
    );
  }

  const isCreator = (challenge: any) => challenge.creatorId === user.id;
  const isParticipant = (challenge: any) =>
    challenge.participants && !!challenge.participants[user.id];

  const filteredCount =
    filteredChallenges.ongoing.length + filteredChallenges.ended.length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 sm:pb-28 lg:pb-32 pt-4 sm:pt-5 lg:pt-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4 sm:space-y-5 lg:space-y-6">
        <ChallengeHeader onHelp={() => setShowHelp(true)} />

        <div
          className={cn(
            "grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6",
            poppins.className,
          )}
        >
          <div className="lg:col-span-8 min-w-0">
            <ChallengeStats
              user={user}
              stats={userStats}
              trophy={<FloatingTrophy />}
            />
          </div>
          <div className="lg:col-span-4 min-w-0">
            <ChallengeLeaderboard
              entries={leaderboard}
              currentUserId={user.id}
            />
          </div>
        </div>

        <ChallengeToolbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onCreate={() => setShowCreateModal(true)}
          onJoinCode={() => setShowJoinCodeModal(true)}
          pendingCount={pendingRequests.length}
        />

        {activeTab === "discover" && (
          <ChallengeSearch
            search={search}
            onSearchChange={setSearch}
            activity={selectedActivity}
            onActivityChange={setSelectedActivity}
            month={monthFilter}
            onMonthChange={setMonthFilter}
            onReset={() => {
              setSearch("");
              setSelectedActivity("");
              setMonthFilter("all");
            }}
            resultCount={filteredCount}
            extraActivities={Array.from(
              new Set([
                ...myChallenges.map((c) => c.activity),
                ...discoverChallenges.map((c) => c.activity),
              ]),
            )}
          />
        )}

        {activeTab === "requests" && (
          <div className="space-y-4">
            {pendingRequests.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5">
                {pendingRequests.map((req: any) => (
                  <RequestCard
                    key={req.id}
                    request={req}
                    onApprove={() =>
                      handleApprove(req.challengeId, req.userId).then(() =>
                        refetchLeaderboard(),
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<UserPlus className="w-10 h-10 text-slate-400" />}
                title="No pending group requests"
                description="When friends ask to enter your private health groups, they'll show up here."
              />
            )}
          </div>
        )}

        {activeTab !== "requests" && filteredCount > 0 && (
          <ChallengeGrid
            challenges={filteredChallenges}
            user={user}
            isCreator={isCreator}
            isParticipant={isParticipant}
            onJoin={(id: string, isPublic: boolean) =>
              handleJoin(id, isPublic)
                .then(() => refetchLeaderboard())
                .catch((err) =>
                  alert(err?.message || "Couldn't join this challenge"),
                )
            }
            onView={(challenge) => setSelectedChallenge(challenge)}
            onLeave={handleLeave}
          />
        )}

        {activeTab === "discover" && filteredCount === 0 && (
          <EmptyState
            icon={<Globe className="w-10 h-10 text-slate-400" />}
            title="No health challenges found"
            description="We couldn't find matches. Try adjusting your search keywords, or create a brand new one yourself!"
            action={() => setShowCreateModal(true)}
            actionLabel="Create Challenge"
          />
        )}

        {activeTab === "my" && filteredCount === 0 && (
          <EmptyState
            icon={<Users className="w-10 h-10 text-slate-400" />}
            title="You haven't joined any groups yet"
            description="Staying active together is easier! Join an open group challenge or start a private one."
            action={() => setActiveTab("discover")}
            actionLabel="Discover Challenges"
          />
        )}
      </div>

      {showCreateModal && (
        <CreateChallengeModal
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreateChallenge}
        />
      )}

      {showJoinCodeModal && (
        <JoinCodeModal
          code={joinCode}
          onCodeChange={setJoinCode}
          onJoin={handleJoinByCode}
          onClose={() => setShowJoinCodeModal(false)}
        />
      )}

      {selectedChallenge && (
        <ChallengeDetail
          challenge={selectedChallenge}
          user={user}
          isCreator={isCreator(selectedChallenge)}
          isParticipant={isParticipant(selectedChallenge)}
          onJoin={() =>
            handleJoin(selectedChallenge.id, selectedChallenge.isPublic)
              .then(() => refetchLeaderboard())
              .catch((err) =>
                alert(err?.message || "Couldn't join this challenge"),
              )
          }
          onLeave={() => handleLeave(selectedChallenge.id)}
          onProgressUpdate={async (id, progress, sessionId) => {
            await handleProgressUpdate(id, progress, sessionId);
            await refetchLeaderboard();
          }}
          onAddComment={handleAddComment}
          onClose={() => setSelectedChallenge(null)}
        />
      )}

      {showHelp && <HelpCarousel onClose={() => setShowHelp(false)} />}
    </div>
  );
}

function ChallengesSkeletonLoader() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 sm:pb-28 lg:pb-32 pt-4 sm:pt-5 lg:pt-6 animate-pulse">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4 sm:space-y-5 lg:space-y-6">
        <div className="h-28 sm:h-32 bg-white rounded-[24px] sm:rounded-[32px] border border-slate-200/60" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6">
          <div className="lg:col-span-8 h-40 sm:h-48 bg-white rounded-[24px] sm:rounded-[32px] border border-slate-200/60" />
          <div className="lg:col-span-4 h-40 sm:h-48 bg-white rounded-[24px] sm:rounded-[32px] border border-slate-200/60" />
        </div>
        <div className="h-14 sm:h-16 bg-white rounded-2xl border border-slate-200/60 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-[28px] border border-slate-200/60 overflow-hidden min-h-[340px]"
            >
              <div className="h-40 sm:h-44 bg-slate-200" />
              <div className="p-4 space-y-3">
                <div className="h-4 bg-slate-200 rounded-md w-2/3" />
                <div className="h-3 bg-slate-100 rounded-md w-full" />
                <div className="h-3 bg-slate-100 rounded-md w-3/4" />
                <div className="pt-3 flex justify-between items-center">
                  <div className="w-16 h-4 bg-slate-100 rounded" />
                  <div className="w-20 h-9 bg-slate-200 rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
