import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Briefcase, FolderKanban, Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "../services/apiClient";

interface StudentProject {
  id: string;
  title: string;
  description: string;
  tech_stack: string | null;
  repo_url: string | null;
  live_url: string | null;
  start_date: string | null;
  end_date: string | null;
}

interface StudentExperience {
  id: string;
  organization: string;
  role_title: string;
  experience_type: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
}

interface StudentWorkspace {
  projects: StudentProject[];
  experiences: StudentExperience[];
}

interface ProjectDraft {
  title: string;
  description: string;
  tech_stack: string;
  repo_url: string;
  live_url: string;
  start_date: string;
  end_date: string;
}

interface ExperienceDraft {
  organization: string;
  role_title: string;
  experience_type: string;
  description: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

const EMPTY_PROJECT: ProjectDraft = {
  title: "",
  description: "",
  tech_stack: "",
  repo_url: "",
  live_url: "",
  start_date: "",
  end_date: "",
};

const EMPTY_EXPERIENCE: ExperienceDraft = {
  organization: "",
  role_title: "",
  experience_type: "INTERNSHIP",
  description: "",
  start_date: "",
  end_date: "",
  is_current: false,
};

const inputClass =
  "w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-indigo-500";

async function responseError(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { detail?: string };
    return body.detail || fallback;
  } catch {
    return fallback;
  }
}

export default function StudentDossierRecords() {
  const [projects, setProjects] = useState<StudentProject[]>([]);
  const [experiences, setExperiences] = useState<StudentExperience[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(EMPTY_PROJECT);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  const [experienceDraft, setExperienceDraft] =
    useState<ExperienceDraft>(EMPTY_EXPERIENCE);
  const [editingExperienceId, setEditingExperienceId] = useState<string | null>(
    null,
  );

  const applyWorkspace = (workspace: StudentWorkspace) => {
    setProjects(workspace.projects ?? []);
    setExperiences(workspace.experiences ?? []);
  };

  useEffect(() => {
    let active = true;

    const loadWorkspace = async () => {
      try {
        const response = await apiFetch("/api/v1/students/me");

        if (!response.ok) {
          throw new Error(
            await responseError(response, "Unable to load Student Dossier."),
          );
        }

        const workspace = (await response.json()) as StudentWorkspace;

        if (active) applyWorkspace(workspace);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load Dossier.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadWorkspace();

    return () => {
      active = false;
    };
  }, []);

  const saveProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        ...projectDraft,
        title: projectDraft.title.trim(),
        description: projectDraft.description.trim(),
        tech_stack: projectDraft.tech_stack.trim() || null,
        repo_url: projectDraft.repo_url.trim() || null,
        live_url: projectDraft.live_url.trim() || null,
        start_date: projectDraft.start_date || null,
        end_date: projectDraft.end_date || null,
      };

      const url = editingProjectId
        ? `/api/v1/students/me/projects/${editingProjectId}`
        : "/api/v1/students/me/projects";

      const response = await apiFetch(url, {
        method: editingProjectId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(
          await responseError(response, "Unable to save project."),
        );
      }

      applyWorkspace((await response.json()) as StudentWorkspace);
      setProjectDraft(EMPTY_PROJECT);
      setEditingProjectId(null);
      setNotice("Project saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save project.");
    } finally {
      setBusy(false);
    }
  };

  const editProject = (project: StudentProject) => {
    setEditingProjectId(project.id);
    setProjectDraft({
      title: project.title,
      description: project.description,
      tech_stack: project.tech_stack ?? "",
      repo_url: project.repo_url ?? "",
      live_url: project.live_url ?? "",
      start_date: project.start_date ?? "",
      end_date: project.end_date ?? "",
    });
    setError("");
    setNotice("");
  };

  const deleteProject = async (project: StudentProject) => {
    if (!window.confirm(`Delete project "${project.title}"?`)) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await apiFetch(
        `/api/v1/students/me/projects/${project.id}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        throw new Error(
          await responseError(response, "Unable to delete project."),
        );
      }

      applyWorkspace((await response.json()) as StudentWorkspace);

      if (editingProjectId === project.id) {
        setEditingProjectId(null);
        setProjectDraft(EMPTY_PROJECT);
      }

      setNotice("Project deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete project.",
      );
    } finally {
      setBusy(false);
    }
  };

  const saveExperience = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        ...experienceDraft,
        organization: experienceDraft.organization.trim(),
        role_title: experienceDraft.role_title.trim(),
        experience_type: experienceDraft.experience_type.trim(),
        description: experienceDraft.description.trim() || null,
        end_date: experienceDraft.is_current
          ? null
          : experienceDraft.end_date || null,
      };

      const url = editingExperienceId
        ? `/api/v1/students/me/experiences/${editingExperienceId}`
        : "/api/v1/students/me/experiences";

      const response = await apiFetch(url, {
        method: editingExperienceId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(
          await responseError(response, "Unable to save experience."),
        );
      }

      applyWorkspace((await response.json()) as StudentWorkspace);
      setExperienceDraft(EMPTY_EXPERIENCE);
      setEditingExperienceId(null);
      setNotice("Experience saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save experience.",
      );
    } finally {
      setBusy(false);
    }
  };

  const editExperience = (experience: StudentExperience) => {
    setEditingExperienceId(experience.id);
    setExperienceDraft({
      organization: experience.organization,
      role_title: experience.role_title,
      experience_type: experience.experience_type,
      description: experience.description ?? "",
      start_date: experience.start_date,
      end_date: experience.end_date ?? "",
      is_current: experience.is_current,
    });
    setError("");
    setNotice("");
  };

  const deleteExperience = async (experience: StudentExperience) => {
    if (!window.confirm(`Delete experience at "${experience.organization}"?`)) {
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await apiFetch(
        `/api/v1/students/me/experiences/${experience.id}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        throw new Error(
          await responseError(response, "Unable to delete experience."),
        );
      }

      applyWorkspace((await response.json()) as StudentWorkspace);

      if (editingExperienceId === experience.id) {
        setEditingExperienceId(null);
        setExperienceDraft(EMPTY_EXPERIENCE);
      }

      setNotice("Experience deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete experience.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="lg:col-span-12 p-6 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-slate-400">
        Loading projects and work experience...
      </div>
    );
  }

  return (
    <section className="lg:col-span-12 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Student Professional Dossier
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Manage your projects and professional experience.
          </p>
        </div>
        <div className="flex gap-2 text-xs text-slate-300">
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
            {projects.length} Projects
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800">
            {experiences.length} Experiences
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Projects */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-white">Projects</h3>
          </div>

          {projects.length === 0 ? (
            <p className="text-xs text-slate-500">No projects added yet.</p>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => (
                <div
                  key={project.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        {project.title}
                      </p>
                      <p className="text-xs text-slate-400 mt-1 whitespace-pre-wrap">
                        {project.description}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => editProject(project)}
                        className="p-2 text-slate-400 hover:text-indigo-300 disabled:opacity-40"
                        title="Edit project"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deleteProject(project)}
                        className="p-2 text-slate-400 hover:text-rose-400 disabled:opacity-40"
                        title="Delete project"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {project.tech_stack && (
                    <p className="text-[11px] text-indigo-300 mt-2">
                      {project.tech_stack}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3 mt-2 text-[11px]">
                    {project.repo_url && (
                      <a
                        href={project.repo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-300 hover:underline"
                      >
                        Repository
                      </a>
                    )}
                    {project.live_url && (
                      <a
                        href={project.live_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-300 hover:underline"
                      >
                        Live Project
                      </a>
                    )}
                    {(project.start_date || project.end_date) && (
                      <span className="text-slate-500">
                        {project.start_date || "—"} to{" "}
                        {project.end_date || "Present"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={saveProject}
            className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
          >
            <h4 className="text-sm font-medium text-slate-200">
              {editingProjectId ? "Edit Project" : "Add Project"}
            </h4>

            <input
              required
              maxLength={160}
              value={projectDraft.title}
              onChange={(e) =>
                setProjectDraft({ ...projectDraft, title: e.target.value })
              }
              placeholder="Project title"
              className={inputClass}
            />

            <textarea
              required
              value={projectDraft.description}
              onChange={(e) =>
                setProjectDraft({
                  ...projectDraft,
                  description: e.target.value,
                })
              }
              placeholder="Project description"
              rows={3}
              className={inputClass}
            />

            <input
              maxLength={255}
              value={projectDraft.tech_stack}
              onChange={(e) =>
                setProjectDraft({
                  ...projectDraft,
                  tech_stack: e.target.value,
                })
              }
              placeholder="Technologies (Python, FastAPI, React)"
              className={inputClass}
            />

            <input
              type="url"
              maxLength={255}
              value={projectDraft.repo_url}
              onChange={(e) =>
                setProjectDraft({ ...projectDraft, repo_url: e.target.value })
              }
              placeholder="Repository URL"
              className={inputClass}
            />

            <input
              type="url"
              maxLength={255}
              value={projectDraft.live_url}
              onChange={(e) =>
                setProjectDraft({ ...projectDraft, live_url: e.target.value })
              }
              placeholder="Live project URL"
              className={inputClass}
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={projectDraft.start_date}
                onChange={(e) =>
                  setProjectDraft({
                    ...projectDraft,
                    start_date: e.target.value,
                  })
                }
                className={inputClass}
              />
              <input
                type="date"
                value={projectDraft.end_date}
                onChange={(e) =>
                  setProjectDraft({
                    ...projectDraft,
                    end_date: e.target.value,
                  })
                }
                className={inputClass}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5 inline mr-1" />
                {busy
                  ? "Saving..."
                  : editingProjectId
                    ? "Update Project"
                    : "Save Project"}
              </button>
              {editingProjectId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditingProjectId(null);
                    setProjectDraft(EMPTY_PROJECT);
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Experience */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-400" />
            <h3 className="font-semibold text-white">Work Experience</h3>
          </div>

          {experiences.length === 0 ? (
            <p className="text-xs text-slate-500">
              No work experience added yet.
            </p>
          ) : (
            <div className="space-y-2">
              {experiences.map((experience) => (
                <div
                  key={experience.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">
                        {experience.role_title}
                      </p>
                      <p className="text-xs text-emerald-300 mt-1">
                        {experience.organization}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {experience.experience_type} • {experience.start_date}{" "}
                        to{" "}
                        {experience.is_current
                          ? "Present"
                          : experience.end_date || "—"}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => editExperience(experience)}
                        className="p-2 text-slate-400 hover:text-indigo-300 disabled:opacity-40"
                        title="Edit experience"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deleteExperience(experience)}
                        className="p-2 text-slate-400 hover:text-rose-400 disabled:opacity-40"
                        title="Delete experience"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {experience.description && (
                    <p className="text-xs text-slate-400 mt-2 whitespace-pre-wrap">
                      {experience.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={saveExperience}
            className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
          >
            <h4 className="text-sm font-medium text-slate-200">
              {editingExperienceId ? "Edit Experience" : "Add Experience"}
            </h4>

            <input
              required
              maxLength={160}
              value={experienceDraft.organization}
              onChange={(e) =>
                setExperienceDraft({
                  ...experienceDraft,
                  organization: e.target.value,
                })
              }
              placeholder="Organization / Company"
              className={inputClass}
            />

            <input
              required
              maxLength={160}
              value={experienceDraft.role_title}
              onChange={(e) =>
                setExperienceDraft({
                  ...experienceDraft,
                  role_title: e.target.value,
                })
              }
              placeholder="Role / Designation"
              className={inputClass}
            />

            <select
              value={experienceDraft.experience_type}
              onChange={(e) =>
                setExperienceDraft({
                  ...experienceDraft,
                  experience_type: e.target.value,
                })
              }
              className={inputClass}
            >
              <option value="INTERNSHIP">Internship</option>
              <option value="FULL_TIME">Full Time</option>
              <option value="PART_TIME">Part Time</option>
              <option value="CONTRACT">Contract</option>
              <option value="RESEARCH">Research</option>
              <option value="VOLUNTEERING">Volunteering</option>
            </select>

            <textarea
              value={experienceDraft.description}
              onChange={(e) =>
                setExperienceDraft({
                  ...experienceDraft,
                  description: e.target.value,
                })
              }
              placeholder="Describe your responsibilities and achievements"
              rows={3}
              className={inputClass}
            />

            <label className="block text-xs text-slate-400">
              Start date
              <input
                required
                type="date"
                value={experienceDraft.start_date}
                onChange={(e) =>
                  setExperienceDraft({
                    ...experienceDraft,
                    start_date: e.target.value,
                  })
                }
                className={`${inputClass} mt-1`}
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={experienceDraft.is_current}
                onChange={(e) =>
                  setExperienceDraft({
                    ...experienceDraft,
                    is_current: e.target.checked,
                    end_date: e.target.checked ? "" : experienceDraft.end_date,
                  })
                }
              />
              This is my current experience
            </label>

            {!experienceDraft.is_current && (
              <label className="block text-xs text-slate-400">
                End date
                <input
                  type="date"
                  value={experienceDraft.end_date}
                  onChange={(e) =>
                    setExperienceDraft({
                      ...experienceDraft,
                      end_date: e.target.value,
                    })
                  }
                  className={`${inputClass} mt-1`}
                />
              </label>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {busy
                  ? "Saving..."
                  : editingExperienceId
                    ? "Update Experience"
                    : "Save Experience"}
              </button>
              {editingExperienceId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditingExperienceId(null);
                    setExperienceDraft(EMPTY_EXPERIENCE);
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
