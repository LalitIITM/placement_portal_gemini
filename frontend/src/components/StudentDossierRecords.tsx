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
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showExperienceForm, setShowExperienceForm] = useState(false);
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

  const saveProject = async (event: FormEvent<HTMLFormElement>): Promise<boolean> => {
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
      setNotice("Project saved.");
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save project.");
      return false;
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

  const saveExperience = async (event: FormEvent<HTMLFormElement>): Promise<boolean> => {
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
      setNotice("Experience saved.");
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save experience.",
      );
      return false;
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
      <div className="lg:col-span-12 p-6 rounded-2xl bg-white border border-line text-sm text-muted">
        Loading projects and work experience...
      </div>
    );
  }

  const projectFormOpen = showProjectForm || editingProjectId !== null;
  const experienceFormOpen = showExperienceForm || editingExperienceId !== null;
  const dateRange = (from?: string | null, to?: string | null, current?: boolean) =>
    from || to ? `${from || "Start not given"} to ${current ? "present" : to || "present"}` : "";
  const EXPERIENCE_LABEL: Record<string, string> = {
    INTERNSHIP: "Internship",
    FULL_TIME: "Full-time",
    PART_TIME: "Part-time",
    CONTRACT: "Contract",
    RESEARCH: "Research",
    VOLUNTEERING: "Volunteering",
  };

  return (
    <div className="stack">
      {error && (
        <div className="alert alert-danger" role="alert">
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          <span>{notice}</span>
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Projects</h2>
            <p>Projects recruiters can open from your profile.</p>
          </div>
          {!projectFormOpen && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowProjectForm(true)}>
              <Plus />
              Add project
            </button>
          )}
        </div>
        {projects.length === 0 && !projectFormOpen ? (
          <div className="empty">
            <FolderKanban />
            <p className="text-[12.5px]">{loading ? "Loading..." : "No projects yet."}</p>
          </div>
        ) : (
          <ul className="list">
            {projects.map((project) => (
              <li key={project.id} className="list-row items-start">
                <div className="grow">
                  <div className="list-title">{project.title}</div>
                  <div className="list-sub whitespace-pre-wrap">{project.description}</div>
                  <div className="job-meta">
                    {project.tech_stack && <span>{project.tech_stack}</span>}
                    {project.repo_url && (
                      <a href={project.repo_url} target="_blank" rel="noreferrer">
                        Repository
                      </a>
                    )}
                    {project.live_url && (
                      <a href={project.live_url} target="_blank" rel="noreferrer">
                        Live site
                      </a>
                    )}
                    {dateRange(project.start_date, project.end_date) && (
                      <span>{dateRange(project.start_date, project.end_date)}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => editProject(project)}
                  className="btn btn-ghost btn-sm"
                  aria-label={`Edit ${project.title}`}
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void deleteProject(project)}
                  className="btn btn-ghost btn-sm"
                  aria-label={`Delete ${project.title}`}
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
        {projectFormOpen && (
          <form
            onSubmit={(e) => {
              void saveProject(e).then((ok) => ok && setShowProjectForm(false));
            }}
            className="card-body stack border-t border-line"
          >
            <h3>{editingProjectId ? "Edit project" : "New project"}</h3>
            <div className="form-grid">
              <div className="field full">
                <label htmlFor="pj-title">Title</label>
                <input
                  id="pj-title"
                  className="input"
                  required
                  maxLength={160}
                  value={projectDraft.title}
                  onChange={(e) => setProjectDraft({ ...projectDraft, title: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="pj-desc">What you built</label>
                <textarea
                  id="pj-desc"
                  className="input textarea"
                  required
                  rows={3}
                  value={projectDraft.description}
                  onChange={(e) => setProjectDraft({ ...projectDraft, description: e.target.value })}
                />
              </div>
              <div className="field full">
                <label htmlFor="pj-tech">Tools and languages</label>
                <input
                  id="pj-tech"
                  className="input"
                  maxLength={255}
                  value={projectDraft.tech_stack}
                  onChange={(e) => setProjectDraft({ ...projectDraft, tech_stack: e.target.value })}
                  placeholder="Python, FastAPI, React"
                />
              </div>
              <div className="field">
                <label htmlFor="pj-repo">Repository link</label>
                <input
                  id="pj-repo"
                  className="input"
                  type="url"
                  maxLength={255}
                  value={projectDraft.repo_url}
                  onChange={(e) => setProjectDraft({ ...projectDraft, repo_url: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="pj-live">Live link</label>
                <input
                  id="pj-live"
                  className="input"
                  type="url"
                  maxLength={255}
                  value={projectDraft.live_url}
                  onChange={(e) => setProjectDraft({ ...projectDraft, live_url: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="pj-start">Started</label>
                <input
                  id="pj-start"
                  className="input"
                  type="date"
                  value={projectDraft.start_date}
                  onChange={(e) => setProjectDraft({ ...projectDraft, start_date: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="pj-end">Finished</label>
                <input
                  id="pj-end"
                  className="input"
                  type="date"
                  value={projectDraft.end_date}
                  onChange={(e) => setProjectDraft({ ...projectDraft, end_date: e.target.value })}
                />
              </div>
            </div>
            <div className="row justify-end">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => {
                  setEditingProjectId(null);
                  setProjectDraft(EMPTY_PROJECT);
                  setShowProjectForm(false);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Save project"}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Work experience</h2>
            <p>Internships, jobs, research and volunteering.</p>
          </div>
          {!experienceFormOpen && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowExperienceForm(true)}>
              <Plus />
              Add experience
            </button>
          )}
        </div>
        {experiences.length === 0 && !experienceFormOpen ? (
          <div className="empty">
            <Briefcase />
            <p className="text-[12.5px]">{loading ? "Loading..." : "No work experience yet."}</p>
          </div>
        ) : (
          <ul className="list">
            {experiences.map((experience) => (
              <li key={experience.id} className="list-row items-start">
                <div className="grow">
                  <div className="list-title">{experience.role_title}</div>
                  <div className="list-sub">
                    {experience.organization} ·{" "}
                    {EXPERIENCE_LABEL[experience.experience_type] ?? experience.experience_type} ·{" "}
                    {dateRange(experience.start_date, experience.end_date, experience.is_current)}
                  </div>
                  {experience.description && (
                    <p className="text-[12.5px] mt-1 whitespace-pre-wrap">{experience.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => editExperience(experience)}
                  className="btn btn-ghost btn-sm"
                  aria-label={`Edit ${experience.role_title}`}
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void deleteExperience(experience)}
                  className="btn btn-ghost btn-sm"
                  aria-label={`Delete ${experience.role_title}`}
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
        {experienceFormOpen && (
          <form
            onSubmit={(e) => {
              void saveExperience(e).then((ok) => ok && setShowExperienceForm(false));
            }}
            className="card-body stack border-t border-line"
          >
            <h3>{editingExperienceId ? "Edit experience" : "New experience"}</h3>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ex-org">Organisation</label>
                <input
                  id="ex-org"
                  className="input"
                  required
                  maxLength={160}
                  value={experienceDraft.organization}
                  onChange={(e) => setExperienceDraft({ ...experienceDraft, organization: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ex-role">Role</label>
                <input
                  id="ex-role"
                  className="input"
                  required
                  maxLength={160}
                  value={experienceDraft.role_title}
                  onChange={(e) => setExperienceDraft({ ...experienceDraft, role_title: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ex-type">Type</label>
                <select
                  id="ex-type"
                  className="select"
                  value={experienceDraft.experience_type}
                  onChange={(e) => setExperienceDraft({ ...experienceDraft, experience_type: e.target.value })}
                >
                  {Object.entries(EXPERIENCE_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ex-start">Started</label>
                <input
                  id="ex-start"
                  className="input"
                  required
                  type="date"
                  value={experienceDraft.start_date}
                  onChange={(e) => setExperienceDraft({ ...experienceDraft, start_date: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ex-end">Finished</label>
                <input
                  id="ex-end"
                  className="input"
                  type="date"
                  disabled={experienceDraft.is_current}
                  value={experienceDraft.end_date}
                  onChange={(e) => setExperienceDraft({ ...experienceDraft, end_date: e.target.value })}
                />
              </div>
              <div className="field justify-end">
                <label className="check font-normal">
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
                  I work here now
                </label>
              </div>
              <div className="field full">
                <label htmlFor="ex-desc">What you did</label>
                <textarea
                  id="ex-desc"
                  className="input textarea"
                  rows={3}
                  value={experienceDraft.description}
                  onChange={(e) => setExperienceDraft({ ...experienceDraft, description: e.target.value })}
                />
              </div>
            </div>
            <div className="row justify-end">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => {
                  setEditingExperienceId(null);
                  setExperienceDraft(EMPTY_EXPERIENCE);
                  setShowExperienceForm(false);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Save experience"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
