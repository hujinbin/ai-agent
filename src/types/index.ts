/**
 * AI Agent 插件的配置选项接口
 */
export interface MCPServerConfig {
  id: string;
  name?: string;
  url: string;
  token?: string;
}

export interface AIAgentOptions {
  /** 浏览器直连的 MCP 配置，令牌对浏览器可见，服务需要允许跨域访问 */
  mcpServers?: MCPServerConfig[];
  /** 启用 MCP 与连接状态；false 禁用，true 在缺少服务配置时也显示提示 */
  mcp?: boolean;
  /**
   * 资料源选择器展示方式
   * - auto: 仅多个资料源时展示，单一资料源自动隐藏
   * - always: 始终展示
   * - never: 不展示选择器
   * @default 'auto'
   */
  mcpSelector?: 'auto' | 'always' | 'never';

  /**
   * 后端站点域名或基础地址，例如 https://example.com 或 http://localhost:8080
   * 插件会在该 host 下拼接 /ai/chat/completion 或 /ai/chat/stream
   * @default '' (使用内置本地回退)
   */
  host?: string;
  
  /**
   * API 密钥/令牌
   * @required true
   */
  secret?: string;
  
  /**
   * 是否启用流式响应
   * @default false
   */
  stream?: boolean;
  
  /**
   * 使用的模型名称，需与后端 /ai/models 返回的模型一致
   * @default 'agnes-3.0-flash'
   */
  model?: string;
  
  /**
   * 是否携带最近十轮已完成的对话上下文（默认携带）
   * @default true
   */
  usingContext?: boolean;

  /**
   * 是否允许后端根据当前问题与对话上下文决定联网检索（默认开启）
   * @default true
   */
  search?: boolean;

  /** 网站客服身份与业务范围，同时用于 MCP 工具规划和最终回复 */
  systemPrompt?: string;
  
  /**
   * 主题：light / dark
   * @default 'light'
   */
  theme?: 'light' | 'dark';
  
  /**
   * 自定义主题色值配置
   */
  colors?: {
    /**
     * 主色调 (按钮、用户消息气泡等)
     * @default '#4096ff'
     */
    primary?: string;
    
    /**
     * 主色调悬停态
     * @default '#2e80ff'
     */
    primaryHover?: string;
    
    /**
     * 背景色
     * @default 浅色主题: '#ffffff', 深色主题: '#1e1e1e'
     */
    background?: string;
    
    /**
     * 文本颜色
     * @default 浅色主题: '#333333', 深色主题: '#f0f0f0'
     */
    text?: string;
    
    /**
     * 边框颜色
     * @default 浅色主题: '#eeeeee', 深色主题: '#3c3c3c'
     */
    border?: string;
    
    /**
     * AI 消息气泡背景色
     * @default 'transparent'
     */
    aiMessageBg?: string;
    
    /**
     * 用户消息气泡背景色 (通常使用主色调)
     * @default 与 primary 相同
     */
    userMessageBg?: string;
    
    /**
     * 头部背景色
     * @default 浅色主题: '#f5f5f5', 深色主题: '#2c2c2c'
     */
    headerBg?: string;
  };
  
  /**
   * 位置：bottom-left/right, top-left/right
   * @default 'bottom-right'
   */
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  
  /**
   * 输入框占位文本
   * @default '请输入问题...'
   */
  placeholder?: string;
  
  /**
   * 面板标题
   * @default 'AI 助手'
   */
  title?: string;
  
  /**
   * 其他自定义选项
   */
  [key: string]: any;
}

/**
 * 联网搜索来源
 */
export interface SearchSource {
  /**
   * 来源标题
   */
  title: string;
  /**
   * 来源链接
   */
  url: string;
  /**
   * 来源摘要
   */
  snippet?: string;
}

/**
 * 聊天消息接口
 */
export interface ChatMessage {
  /**
   * 消息发送角色：'user' 或 'ai'
   */
  role: 'user' | 'ai';
  
  /**
   * 消息内容
   */
  content: string;
}

/**
 * API响应接口（普通模式）
 */
export interface ApiResponse {
  code: number;
  data: {
    choices: Array<{
      message: {
        content: string;
        role: string;
      };
    }>;
  };
  msg: string;
}

/**
 * 流式响应数据块接口
 */
export interface StreamChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string;
    };
    finish_reason?: string;
    usage?: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
    };
  }>;
}

/**
 * 流式请求体接口
 */
export interface StreamRequest {
  messages: ChatMessage[];
}

/**
 * 简单请求体接口
 */
export interface SimpleRequest {
  content: string;
}

/**
 * 位置样式映射类型
 */
export type PositionStyleKey = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export type PositionStyles = {
  [key in PositionStyleKey]: {
    [cssProperty: string]: string;
  };
};
