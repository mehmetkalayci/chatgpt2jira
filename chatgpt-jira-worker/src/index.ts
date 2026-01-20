/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
	async fetch(req: Request, env: Env): Promise<Response> {
		if (req.method === 'OPTIONS') {
			return new Response(null, {
				status: 204,
				headers: {
					'Access-Control-Allow-Origin': 'https://chatgpt.com',
					'Access-Control-Allow-Methods': 'POST, OPTIONS',
					'Access-Control-Allow-Headers': 'Content-Type',
				},
			});
		}

		if (req.method !== 'POST') {
			return new Response('Method Not Allowed', { status: 405 });
		}

		const { text, projectKey } = await req.json() as { text: string; projectKey: string };

		const jiraPayload = {
			fields: {
				project: { key: projectKey },
				summary: text.slice(0, 120),
				description: text,
				issuetype: {
					name: 'Task',
				},
			},
		};

		const jiraRes = await fetch(`${env.JIRA_BASE_URL}/rest/api/3/issue`, {
			method: 'POST',
			headers: {
				Authorization: `Basic ${env.JIRA_TOKEN}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify(jiraPayload),
		});

		return new Response(await jiraRes.text(), {
			status: jiraRes.status,
			headers: {
				'Access-Control-Allow-Origin': 'https://chatgpt.com',
			},
		});
	},
};

interface Env {
	JIRA_BASE_URL: string;
	JIRA_TOKEN: string;
}