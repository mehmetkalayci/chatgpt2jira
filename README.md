# ChatGPT to Jira

This project integrates ChatGPT with Jira by allowing users to create Jira tasks directly from selected text in ChatGPT conversations.

## Project Structure

The project consists of two main components:

### 1. Browser Extension (`ext/`)
- **Manifest Version**: 3
- **Target Site**: https://chatgpt.com/
- **Functionality**: Adds a context menu when text is selected on ChatGPT pages
- **Action**: "Create Task" button that sends selected text to the Cloudflare Worker

### 2. Cloudflare Worker (`chatgpt-jira-worker/`)
- **Framework**: Cloudflare Workers with Wrangler
- **Language**: TypeScript
- **Functionality**: Receives text and project key, creates Jira issues via REST API
- **Environment Variables**:
  - `JIRA_BASE_URL`: Your Jira instance URL
  - `JIRA_TOKEN`: Jira API token for authentication

## How It Works

1. **User Interaction**: On ChatGPT, select any text you want to turn into a Jira task
2. **Context Menu**: A "Create Task" button appears
3. **API Call**: Clicking the button sends the selected text to the Cloudflare Worker
4. **Jira Integration**: The worker creates a new task in the specified Jira project with:
   - **Summary**: First 120 characters of the selected text
   - **Description**: Full selected text
   - **Issue Type**: Task
   - **Project**: Currently hardcoded to "TP1" (configurable)

## Setup Instructions

### Cloudflare Worker Setup
1. Navigate to `chatgpt-jira-worker/`
2. Install dependencies: `npm install`
3. Configure environment variables in Wrangler:
   ```bash
   wrangler secret put JIRA_BASE_URL
   wrangler secret put JIRA_TOKEN
   ```
4. Deploy: `npm run deploy`

### Browser Extension Setup
1. Navigate to `ext/`
2. Load the extension in your browser (for development):
   - Chrome: Go to `chrome://extensions/`, enable "Developer mode", click "Load unpacked", select the `ext/` folder
3. Update the worker URL in `manifest.json` and `content.js` if needed

## Development

### Worker
- `npm run dev`: Start development server
- `npm test`: Run tests with Vitest
- `npm run deploy`: Deploy to Cloudflare

### Extension
- Modify `content.js` for extension behavior
- Update `manifest.json` for permissions and metadata

## Security Notes
- Jira API token is stored as a Cloudflare secret
- CORS is configured to only allow requests from chatgpt.com
- The extension requires `activeTab` permission for functionality

## Future Enhancements
- Configurable project keys
- Support for different issue types
- User authentication and project selection
- Error handling and user feedback in the extension