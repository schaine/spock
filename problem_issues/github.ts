// The few calls the daily issues job makes to GitHub's REST API, with the
// workflow's built-in token (.github/workflows/problem-issues.yml).

export interface GitHub {
  /** "owner/name". */
  repository: string;
  /** GitHub's built-in token for the workflow run. */
  token: string;
  fetch: typeof fetch;
}

/** Every issue the job opens is assigned to the Owner. */
const OWNER = "schaine";

export interface JobIssue {
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
}

export class GitHubIssues {
  constructor(private readonly github: GitHub) {}

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await this.github.fetch(`https://api.github.com/repos/${this.github.repository}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.github.token}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`GitHub answered ${response.status} to ${method} ${path}.`);
    }
    return await response.json();
  }

  /**
   * The issues the job opened, open or closed. Anyone can open an issue on a
   * public repo: theirs are left out. The workflow's built-in token writes
   * as a bot account; a person cannot, so a copy of a job's hidden line in a
   * person's issue is ignored.
   */
  async listJobIssues(): Promise<JobIssue[]> {
    const found: JobIssue[] = [];
    for (let page = 1;; page++) {
      const listed = await this.call("GET", `/issues?state=all&per_page=100&page=${page}`) as {
        number: number;
        title: string;
        body: string | null;
        state: "open" | "closed";
        user: { type: string } | null;
        pull_request?: unknown;
      }[];
      for (const item of listed) {
        if (item.body && !item.pull_request && item.user?.type === "Bot") {
          found.push({ number: item.number, title: item.title, body: item.body, state: item.state });
        }
      }
      if (listed.length < 100) return found;
    }
  }

  async open(title: string, body: string): Promise<JobIssue> {
    const created = await this.call("POST", "/issues", { title, body, assignees: [OWNER] }) as { number: number };
    return { number: created.number, title, body, state: "open" };
  }

  async edit(
    number: number,
    changes: { title?: string; body?: string; state?: "closed"; state_reason?: "completed" },
  ): Promise<void> {
    await this.call("PATCH", `/issues/${number}`, changes);
  }

  async comment(number: number, body: string): Promise<void> {
    await this.call("POST", `/issues/${number}/comments`, { body });
  }
}
