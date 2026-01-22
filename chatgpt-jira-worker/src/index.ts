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
		const url = new URL(req.url);

		// OAuth callback route
		if (url.pathname === '/oauth-callback') {
			const code = url.searchParams.get('code');
			const state = url.searchParams.get('state');
			const error = url.searchParams.get('error');

			if (error) {
				return new Response(
					`<html><body><h1>Authorization Error</h1><p>${error}</p></body></html>`,
					{
						status: 400,
						headers: { 'Content-Type': 'text/html' },
					}
				);
			}

			if (!code) {
				return new Response(
					'<html><body><h1>Error</h1><p>No authorization code received</p></body></html>',
					{
						status: 400,
						headers: { 'Content-Type': 'text/html' },
					}
				);
			}

			return new Response(
				`<!DOCTYPE html>
<html>
<head>
  <title>Jira OAuth Callback</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      margin: 0;
    }
    .container {
      text-align: center;
      background: white;
      padding: 40px;
      border-radius: 8px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
    }
    .spinner {
      width: 50px;
      height: 50px;
      border: 4px solid #f3f3f3;
      border-top: 4px solid #667eea;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 20px;
    }
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    p {
      color: #333;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="spinner"></div>
    <p id="message">Processing authorization...</p>
  </div>
  <script>
    const code = '${code}';
    const state = '${state}';
    
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage({
        type: 'OAUTH_CODE',
        code: code,
        state: state
      }, '*');
      document.getElementById('message').textContent = '✓ Authorization successful! Closing...';
      document.getElementById('message').style.color = 'green';
      setTimeout(() => {
        window.close();
      }, 1500);
    } else {
      document.getElementById('message').textContent = 'Error: Opener window closed';
      document.getElementById('message').style.color = 'red';
    }
  </script>
</body>
</html>`,
				{
					status: 200,
					headers: { 'Content-Type': 'text/html' },
				}
			);
		}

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