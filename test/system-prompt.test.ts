import AIAgent from '../src/ai-agent';
import { streamFixture, tick } from './streamFixture';

const sitePrompt = '你是本站客服。作者、文章默认指本站，先查询已启用的站内资料工具。';
const reply = (content: string) => streamFixture([
  `event: message\ndata: ${JSON.stringify({ content })}\n\nevent: done\ndata: {}\n\n`
]).response;
const rpcReply = (result: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: (name: string) => name === 'Content-Type' ? 'application/json' : null },
  text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result })
});

describe('站点客服提示', () => {
  let agent: AIAgent | undefined;

  beforeEach(() => {
    (global.fetch as jest.Mock).mockReset();
    document.body.innerHTML = '';
  });
  afterEach(() => agent?.destroy());

  test('关闭历史上下文时，每轮仍发送去除首尾空白的站点提示', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(reply('天明在本站发表 8 篇文章'))
      .mockResolvedValueOnce(reply('本站资料已说明发表数量'));
    agent = new AIAgent({
      host: 'http://localhost:8080', stream: false, search: false,
      usingContext: false, systemPrompt: ` \n${sitePrompt}\t `
    });
    agent.sendMessage('天明有几篇文章？');
    await tick();
    agent.sendMessage('你指的是哪个网站？');
    await tick();
    const calls = (global.fetch as jest.Mock).mock.calls;
    expect(calls.every(call => call[0].endsWith('/api/ai/chat/stream'))).toBe(true);
    expect(JSON.parse(calls[0][1].body).messages).toEqual([
      { role: 'system', content: sitePrompt },
      { role: 'user', content: '天明有几篇文章？' }
    ]);
    expect(JSON.parse(calls[1][1].body).messages).toEqual([
      { role: 'system', content: sitePrompt },
      { role: 'user', content: '你指的是哪个网站？' }
    ]);
  });

  test.each([true, false])('stream=%s 时站点提示都保留，展示方式遵循配置', async stream => {
    const pending = streamFixture([
      'event: message\ndata: {"content":"本站作者资料"}\n\n'
    ], true);
    (global.fetch as jest.Mock).mockResolvedValueOnce(pending.response);
    agent = new AIAgent({
      host: 'http://localhost:8080', stream, search: false,
      usingContext: false, systemPrompt: sitePrompt
    });
    agent.sendMessage('查一下本站作者');
    await tick();
    const call = (global.fetch as jest.Mock).mock.calls[0];
    expect(call[0]).toBe('http://localhost:8080/api/ai/chat/stream');
    expect(JSON.parse(call[1].body).messages[0]).toEqual({ role: 'system', content: sitePrompt });
    const content = document.querySelector('.ai-agent-msg-ai .ai-agent-msg-content') as HTMLElement;
    expect(content.textContent?.includes('本站作者资料')).toBe(stream);
    pending.push('event: done\ndata: {}\n\n');
    pending.close();
    await tick();
    expect(content.textContent).toBe('本站作者资料');
  });

  test('站内作者问题的每轮 MCP 规划与最终回复都收到相同站点提示', async () => {
    const author = { id: 'author-1', nickname: '天明', articleNum: 8, url: 'https://blog.example.com/user/author-1' };
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(rpcReply({ protocolVersion: '2025-03-26' }))
      .mockResolvedValueOnce({ ok: true, status: 202, headers: { get: () => null } })
      .mockResolvedValueOnce(rpcReply({ tools: [
        { name: 'list_authors', inputSchema: { type: 'object' } },
        { name: 'get_user_stats', inputSchema: { type: 'object' } }
      ] }))
      .mockResolvedValueOnce(reply('[{"tool":"mcp_0","arguments":{"keyword":"天明"}}]'))
      .mockResolvedValueOnce(rpcReply({ content: [{ type: 'text', text: JSON.stringify({ success: true, data: { authors: [author] } }) }] }))
      .mockResolvedValueOnce(reply('[{"tool":"mcp_1","arguments":{"userIdentifier":"author-1"}}]'))
      .mockResolvedValueOnce(rpcReply({ content: [{ type: 'text', text: JSON.stringify({ success: true, data: { user: author, stats: { articleCount: 8 } } }) }] }))
      .mockResolvedValueOnce(reply('[]'))
      .mockResolvedValueOnce(reply('天明在本站发表 8 篇文章'));
    agent = new AIAgent({
      host: 'http://localhost:8080', stream: true, search: false,
      usingContext: false, systemPrompt: sitePrompt,
      mcpServers: [{ id: 'articles', name: '站内文章库', url: 'https://mcp.example.com/mcp' }]
    });
    agent.sendMessage('天明有几篇文章？');
    await tick();
    const calls = (global.fetch as jest.Mock).mock.calls;
    const aiRequests = calls.filter(call => call[0].endsWith('/api/ai/chat/stream'))
      .map(call => JSON.parse(call[1].body));
    expect(aiRequests).toHaveLength(4);
    // 规划请求将工具选择指令前置，其余请求仍以站点提示开头；站点提示始终随每轮传递。
    const isPlanning = (request: { messages: Array<{ role: string; content: string }> }) =>
      request.messages.some(message => message.role === 'system' && message.content.includes('选择所需 MCP 查询工具'));
    expect(aiRequests.filter(isPlanning).every(request =>
      request.messages[0].role === 'system' && request.messages[0].content.includes('选择所需 MCP 查询工具'))).toBe(true);
    expect(aiRequests.filter(request => !isPlanning(request)).every(request =>
      request.messages[0].role === 'system' && request.messages[0].content === sitePrompt)).toBe(true);
    expect(aiRequests.every(request => request.messages.some((message: { role: string; content: string }) =>
      message.role === 'system' && message.content === sitePrompt))).toBe(true);
    expect(aiRequests.every(request => request.messages.filter((message: { role: string }) => message.role === 'user').length === 1)).toBe(true);
    const toolCalls = calls.filter(call => call[0] === 'https://mcp.example.com/mcp')
      .map(call => JSON.parse(call[1].body)).filter(body => body.method === 'tools/call');
    expect(toolCalls.map(body => body.params)).toEqual([
      { name: 'list_authors', arguments: { keyword: '天明' } },
      { name: 'get_user_stats', arguments: { userIdentifier: 'author-1' } }
    ]);
    expect(aiRequests.at(-1).messages.at(-1).content).toContain('articleCount');
    expect(document.querySelector('.ai-agent-msg-ai .ai-agent-msg-content')?.textContent).toContain('8 篇文章');
  });

  test('多轮仅带一份站点提示，欢迎语与提示本身不重复进入历史', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(reply('天明在本站发表 8 篇文章'))
      .mockResolvedValueOnce(reply('已经查询了本站资料'));
    agent = new AIAgent({ host: 'http://localhost:8080', stream: true, systemPrompt: sitePrompt });
    const welcome = document.querySelector('.ai-agent-welcome')?.textContent?.trim();
    expect(welcome).toBeTruthy();
    agent.sendMessage('天明有几篇文章？');
    await tick();
    agent.sendMessage('这些是本站文章吗？');
    await tick();
    const messages = JSON.parse((global.fetch as jest.Mock).mock.calls[1][1].body).messages;
    expect(messages).toEqual([
      { role: 'system', content: sitePrompt },
      { role: 'user', content: '天明有几篇文章？' },
      { role: 'assistant', content: '天明在本站发表 8 篇文章' },
      { role: 'user', content: '这些是本站文章吗？' }
    ]);
    expect(JSON.stringify(messages)).not.toContain(welcome);
  });

  test.each([undefined, '', ' \n\t '])('空站点提示 %p 保留普通 JSON completion 兼容入口', async systemPrompt => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ code: 200, data: { choices: [{ message: { content: '普通回复' } }] } })
    });
    agent = new AIAgent({
      host: 'http://localhost:8080', stream: false, search: false,
      usingContext: false, systemPrompt
    });
    agent.sendMessage('你好');
    await tick();
    const call = (global.fetch as jest.Mock).mock.calls[0];
    expect(call[0]).toBe('http://localhost:8080/api/ai/chat/completion');
    expect(JSON.parse(call[1].body)).toEqual({ content: '你好' });
  });

  test('重新初始化可更换或清空站点提示，每个实例使用自己的配置', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(reply('第一站回复'))
      .mockResolvedValueOnce(reply('第二站回复'))
      .mockResolvedValueOnce(reply('无站点提示的回复'));
    const options = { host: 'http://localhost:8080', stream: true, systemPrompt: sitePrompt };
    agent = new AIAgent(options);
    options.systemPrompt = '你是另一家网站的客服。';
    agent.sendMessage('介绍本站');
    await tick();
    agent.destroy();
    agent = new AIAgent(options);
    agent.sendMessage('介绍本站');
    await tick();
    agent.destroy();
    agent = new AIAgent({ ...options, systemPrompt: '' });
    agent.sendMessage('介绍本站');
    await tick();
    const messages = (global.fetch as jest.Mock).mock.calls.map(call => JSON.parse(call[1].body).messages);
    expect(messages[0][0]).toEqual({ role: 'system', content: sitePrompt });
    expect(messages[1][0]).toEqual({ role: 'system', content: '你是另一家网站的客服。' });
    expect(messages[2]).toEqual([{ role: 'user', content: '介绍本站' }]);
  });

  test.each([null, 17, false, {}, []])('拒绝非文本的站点提示 %p', value => {
    expect(() => new AIAgent({ systemPrompt: value as unknown as string })).toThrow('systemPrompt 需要为文本');
    expect(document.querySelector('.ai-agent-panel')).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
