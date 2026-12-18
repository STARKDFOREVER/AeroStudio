const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const toolRegistry = require('./toolRegistry');
const sourceRepoManager = require('./sourceRepoManager');
const kicadIntegration = require('./kicadIntegration');
const collabEngine = require('./collabEngine');
const designSkillsManager = require('./designSkillsManager');

function loadDatasheets(extensionPath) {
  const wsRoot = toolRegistry.getWorkspaceRoot();
  const regPath = [
    wsRoot ? path.join(wsRoot, 'datasheets', 'registry.json') : '',
    path.join(extensionPath, 'media', 'datasheets-registry.json')
  ].find(p => p && fs.existsSync(p));
  if (!regPath) return [];
  try {
    return JSON.parse(fs.readFileSync(regPath, 'utf8')).chips || [];
  } catch (_) {
    return [];
  }
}

/**
 * Pure incremental extension over native VS Code + GitHub Copilot using official public APIs:
 * - 7 native Language Model Tools (vscode.lm.registerTool) for Agent Mode
 * - @aerostudio Chat Participant (vscode.chat.createChatParticipant) with /skill, /sync, /check, /sources, /drc, /datasheet
 */
function registerCopilotExtensions(context) {
  if (vscode.lm && typeof vscode.lm.registerTool === 'function') {
    const safeRegister = (name, handler) => {
      try {
        context.subscriptions.push(vscode.lm.registerTool(name, {
          async invoke(options, _token) {
            const text = await handler(options.input || {});
            return new vscode.LanguageModelToolResult([new vscode.LanguageModelTextPart(String(text))]);
          }
        }));
      } catch (_) {}
    };

    safeRegister('aerostudio_list_upstream_sources', async () => {
      return JSON.stringify(sourceRepoManager.listAllReposStatus(), null, 2);
    });

    safeRegister('aerostudio_list_design_skills', async () => {
      return JSON.stringify(designSkillsManager.listDesignSkills(context.extensionPath), null, 2);
    });

    safeRegister('aerostudio_load_design_skill', async (input) => {
      const skill = designSkillsManager.loadDesignSkill(context.extensionPath, input.skillName);
      return skill ? skill.content : `未找到设计技能: ${input.skillName}`;
    });

    safeRegister('aerostudio_sync_hw_sw_design', async () => {
      return JSON.stringify(await collabEngine.syncHwSwDesign(), null, 2);
    });

    safeRegister('aerostudio_check_design_consistency', async () => {
      return JSON.stringify(collabEngine.checkDesignConsistency(), null, 2);
    });

    safeRegister('aerostudio_run_kicad_drc', async (input) => {
      const res = await kicadIntegration.runRealPcbDrc(input.pcbPath);
      return JSON.stringify(res, null, 2);
    });

    safeRegister('aerostudio_lookup_datasheet', async (input) => {
      const q = String(input.query || '').toLowerCase();
      const chips = loadDatasheets(context.extensionPath).filter(c =>
        !q || c.part.toLowerCase().includes(q) || c.vendor.toLowerCase().includes(q)
      );
      return JSON.stringify(chips, null, 2);
    });
  }

  if (vscode.chat && typeof vscode.chat.createChatParticipant === 'function') {
    try {
      const participant = vscode.chat.createChatParticipant('aerostudio.assistant', async (request, _chatContext, stream, token) => {
        let domainData = '';
        if (request.command === 'skill') {
          const name = (request.prompt || '').trim();
          const skill = name ? designSkillsManager.loadDesignSkill(context.extensionPath, name) : null;
          domainData = skill
            ? `已加载专业设计技能 [${skill.name}]：\n${skill.content}`
            : '可用工程设计技能列表：\n```json\n' + JSON.stringify(designSkillsManager.listDesignSkills(context.extensionPath), null, 2) + '\n```';
        } else if (request.command === 'sync') {
          stream.progress('正在根据 aerostudio.project.json 同步跨模块硬件/固件/仿真文件...');
          domainData = '跨模块同步结果：\n```json\n' + JSON.stringify(await collabEngine.syncHwSwDesign(), null, 2) + '\n```';
        } else if (request.command === 'check') {
          domainData = '跨模块软硬件一致性检查结果：\n```json\n' + JSON.stringify(collabEngine.checkDesignConsistency(), null, 2) + '\n```';
        } else if (request.command === 'sources') {
          domainData = 'AeroStudio 33 个上游开源源码树状态：\n```json\n' + JSON.stringify(sourceRepoManager.listAllReposStatus(), null, 2) + '\n```';
        } else if (request.command === 'drc') {
          stream.progress('正在调用 kicad-cli 运行真实 PCB DRC...');
          domainData = 'KiCad CLI 真实 DRC 报告：\n```json\n' + JSON.stringify(await kicadIntegration.runRealPcbDrc(), null, 2) + '\n```';
        } else if (request.command === 'datasheet') {
          const q = (request.prompt || '').trim().toLowerCase();
          const chips = loadDatasheets(context.extensionPath).filter(c =>
            !q || c.part.toLowerCase().includes(q) || c.vendor.toLowerCase().includes(q)
          );
          domainData = '官方原厂芯片数据手册索引：\n```json\n' + JSON.stringify(chips, null, 2) + '\n```';
        }

        if (request.model && typeof request.model.sendRequest === 'function') {
          const msgs = [
            vscode.LanguageModelChatMessage.User(
              `你是 AeroStudio 全栈软硬件协同设计助手（挂载于原生 Copilot）。严格依据以下实时工程数据与设计技能规范回答用户需求：\n${domainData}\n\n用户请求：${request.prompt || '请分析上述数据并给出可执行的工程协同设计建议'}`
            )
          ];
          const chatRes = await request.model.sendRequest(msgs, {}, token);
          for await (const fragment of chatRes.text) {
            stream.markdown(fragment);
          }
        } else {
          stream.markdown(domainData || '请在原生 Copilot Chat 面板中选择模型后向 `@aerostudio` 提问。');
        }
      });

      participant.iconPath = vscode.Uri.file(path.join(context.extensionPath, 'media', 'aerostudio-activity.svg'));
      context.subscriptions.push(participant);
    } catch (_) {}
  }
}

module.exports = { registerCopilotExtensions, loadDatasheets };
