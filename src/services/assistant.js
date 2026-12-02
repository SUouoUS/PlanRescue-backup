import {propose} from './planner.js';
// Provider-independent adapter: future server adapters must return validated proposals.
export const ruleAssistant={mode:'rules',review:async(request,context)=>propose(request,context.tasks,context.settings)};
