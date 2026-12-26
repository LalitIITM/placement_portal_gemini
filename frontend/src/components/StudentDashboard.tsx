import {
  Activity,
  Award,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  UserRound,
  ArrowRight,
  Building2,
} from "lucide-react";

type Props = {
  ctx: any;
};

const formatDate = (value?: string) => {
  if (!value) return "Date not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const isFutureDate = (value?: string) => {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() >= Date.now();
};

const stageCompleted = (stage: any) => {
  const status = String(stage.statusText || "").toLowerCase();
  return (
    [
      "yes",
      "hire",
      "pass",
      "passed",
      "complete",
      "completed",
      "cleared",
      "qualified",
    ].some((word) => status.includes(word)) ||
    (stage.maxMarks > 0 && stage.obtainedMarks >= stage.minRequired)
  );
};

function StatCard({
  icon: Icon,
  label,
  value,
  subtitle,
}: {
  icon: any;
  label: string;
  value: string | number;
  subtitle: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
          <Icon size={19} />
        </div>
      </div>
      <div className="mt-3 text-3xl font-bold text-slate-900">{value}</div>
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}

export default function StudentDashboard({ ctx }: Props) {
  const {
    user,
    fullName,
    jobs = [],
    applications = [],
    interviews = [],
    offers = [],
    trainingStages = [],
    activitySubmissions = [],
    badges = [],
    resumes = [],
    isPlaced,
    evaluateEligibilityForDrive,
    setActiveTab,
    activeStudentRoll,
  } = ctx;

  const roll = String(activeStudentRoll || "")
    .trim()
    .toUpperCase();

  const myApplications = applications.filter(
    (item: any) =>
      String(item.studentRoll || "")
        .trim()
        .toUpperCase() === roll,
  );

  const myInterviews = interviews.filter(
    (item: any) =>
      String(item.studentRoll || "")
        .trim()
        .toUpperCase() === roll,
  );

  const myOffers = offers.filter(
    (item: any) =>
      String(item.studentRoll || "")
        .trim()
        .toUpperCase() === roll,
  );

  const myActivities = activitySubmissions.filter(
    (item: any) =>
      String(item.studentEmail || "")
        .trim()
        .toLowerCase() ===
      String(user?.email || "")
        .trim()
        .toLowerCase(),
  );

  const eligibleJobs = jobs.filter((job: any) => {
    try {
      return evaluateEligibilityForDrive(job).eligible;
    } catch {
      return false;
    }
  });

  const upcomingInterviews = myInterviews
    .filter(
      (item: any) =>
        ["SCHEDULED", "CONFIRMED"].includes(item.status) &&
        isFutureDate(item.scheduledAt),
    )
    .sort(
      (a: any, b: any) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );

  const upcomingDeadlines = jobs
    .filter((job: any) => isFutureDate(job.applicationDeadline))
    .sort(
      (a: any, b: any) =>
        new Date(a.applicationDeadline).getTime() -
        new Date(b.applicationDeadline).getTime(),
    )
    .slice(0, 4);

  const completedStages = trainingStages.filter(stageCompleted).length;
  const stagePercent = trainingStages.length
    ? Math.round((completedStages / trainingStages.length) * 100)
    : 0;

  const pendingActivities = myActivities.filter(
    (item: any) => item.reviewStatus === "PENDING_COORDINATOR",
  ).length;

  const activeOffers = myOffers.filter(
    (item: any) => item.status === "ISSUED" || item.status === "ACCEPTED",
  );

  const recentApplications = [...myApplications]
    .sort(
      (a: any, b: any) =>
        new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime(),
    )
    .slice(0, 5);

  const quickActions = [
    {
      label: "Browse opportunities",
      description: "Explore jobs and internships",
      icon: BriefcaseBusiness,
      tab: "RECRUITMENT",
    },
    {
      label: "My profile & resumes",
      description: "Review your profile and documents",
      icon: UserRound,
      tab: "IDENTITY",
    },
    {
      label: "Training & readiness",
      description: "View your training progress",
      icon: GraduationCap,
      tab: "TRAINING",
    },
  ];

  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#4A0012] to-[#800020] p-7 text-white shadow-md">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-amber-200">
              IIT Madras BS Placement Portal
            </p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
              Welcome back, {fullName || user?.name || "Student"}!
            </h1>
            <p className="mt-2 text-sm text-rose-100">
              Your placement journey, applications and readiness at a glance.
            </p>
          </div>
          <div className="rounded-xl border border-amber-300/30 bg-white/10 p-4">
            <div className="flex items-center gap-2 text-amber-200">
              <GraduationCap size={20} />
              <span className="text-sm font-semibold">Placement status</span>
            </div>
            <p className="mt-2 text-xl font-bold">
              {isPlaced ? "Placed" : "In Progress"}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={BriefcaseBusiness}
          label="Eligible opportunities"
          value={eligibleJobs.length}
          subtitle="Based on your current eligibility"
        />
        <StatCard
          icon={FileText}
          label="Applications"
          value={myApplications.length}
          subtitle="Your submitted applications"
        />
        <StatCard
          icon={Award}
          label="Skill badges"
          value={badges.length}
          subtitle="Badges earned"
        />
        <StatCard
          icon={FileText}
          label="Resumes"
          value={resumes.length}
          subtitle="Documents in your profile"
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Placement readiness
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Progress based on your recorded training stages
              </p>
            </div>
            <span className="text-2xl font-bold text-[#800020]">
              {stagePercent}%
            </span>
          </div>

          <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#800020] transition-all"
              style={{ width: `${stagePercent}%` }}
            />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[1, 2, 3].map((level) => {
              const stages = trainingStages.filter(
                (stage: any) => stage.level === level,
              );
              const completed = stages.filter(stageCompleted).length;

              return (
                <div
                  key={level}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Level {level}
                  </p>
                  <p className="mt-2 text-lg font-bold text-slate-900">
                    {completed}/{stages.length}
                  </p>
                  <p className="text-xs text-slate-500">Stages completed</p>
                </div>
              );
            })}
          </div>

          <button
            onClick={() => setActiveTab("TRAINING")}
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#800020] hover:underline"
          >
            View training details <ArrowRight size={16} />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Quick actions</h2>
          <div className="mt-4 space-y-3">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.tab}
                  onClick={() => setActiveTab(action.tab)}
                  className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left transition hover:border-amber-400 hover:bg-amber-50/50"
                >
                  <div className="rounded-lg bg-rose-50 p-2 text-[#800020]">
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">
                      {action.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {action.description}
                    </p>
                  </div>
                  <ArrowRight size={16} className="text-slate-400" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Recent applications
            </h2>
            <button
              onClick={() => setActiveTab("RECRUITMENT")}
              className="text-xs font-semibold text-[#800020] hover:underline"
            >
              View all
            </button>
          </div>

          {recentApplications.length === 0 ? (
            <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
              You have not submitted any applications yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {recentApplications.map((item: any) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {item.jobTitle}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <Building2 size={13} /> {item.companyName}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                      {item.status.replaceAll("_", " ")}
                    </span>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatDate(item.appliedAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Coming up</h2>

          <div className="mt-4 space-y-4">
            {upcomingInterviews.slice(0, 3).map((item: any) => (
              <div key={item.id} className="flex gap-3">
                <div className="rounded-lg bg-rose-50 p-2 text-[#800020]">
                  <CalendarDays size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {item.companyName} — Interview
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.roundType.replaceAll("_", " ")} ·{" "}
                    {formatDate(item.scheduledAt)}
                  </p>
                </div>
              </div>
            ))}

            {upcomingDeadlines.slice(0, 3).map((item: any) => (
              <div key={item.id} className="flex gap-3">
                <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
                  <Clock size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {item.companyName} — Application deadline
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDate(item.applicationDeadline)}
                  </p>
                </div>
              </div>
            ))}

            {upcomingInterviews.length === 0 &&
              upcomingDeadlines.length === 0 && (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                  No upcoming interviews or application deadlines found.
                </p>
              )}
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Training & activity snapshot
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 p-4">
              <BookOpen className="text-[#800020]" size={20} />
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {trainingStages.length}
              </p>
              <p className="text-xs text-slate-500">Training stages</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4">
              <Activity className="text-[#800020]" size={20} />
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {myActivities.length}
              </p>
              <p className="text-xs text-slate-500">Activity submissions</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600">
            {pendingActivities} activity submission(s) awaiting coordinator
            review.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Offers & placement
          </h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-sm text-slate-600">Active offers</span>
              <span className="text-lg font-bold text-slate-900">
                {activeOffers.length}
              </span>
            </div>
            {activeOffers.slice(0, 2).map((offer: any) => (
              <div
                key={offer.id}
                className="rounded-lg border border-slate-200 p-3"
              >
                <p className="text-sm font-semibold text-slate-800">
                  {offer.companyName} — {offer.roleTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {offer.ctcLpa} LPA · {offer.status}
                </p>
              </div>
            ))}
            {activeOffers.length === 0 && (
              <p className="text-sm text-slate-500">
                No active offers recorded.
              </p>
            )}
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <CheckCircle2 size={17} className="text-emerald-600" />
              {isPlaced ? "Placement recorded" : "Placement process ongoing"}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
