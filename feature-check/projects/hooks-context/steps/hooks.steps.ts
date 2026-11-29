import {
  After, AfterAll, AfterFeature, AfterGroup, AfterRule, AfterStep, AfterWorker,
  Before, BeforeAll, BeforeFeature, BeforeGroup, BeforeRule, BeforeStep, BeforeWorker,
} from '@bddr/runtime';

// Every hook level writes a "trace" log line; the feature check reads them from the events in order.
BeforeAll((ctx) => { ctx.run.set('seed', 'run-seed'); ctx.log.info('trace BeforeAll'); });
AfterAll((ctx) => ctx.log.info('trace AfterAll'));
BeforeWorker((ctx) => ctx.log.info('trace BeforeWorker'));
AfterWorker((ctx) => ctx.log.info('trace AfterWorker'));
BeforeGroup((ctx) => { ctx.group.set('g', `group-${ctx.groupName}`); ctx.log.info(`trace BeforeGroup ${ctx.groupName}`); });
AfterGroup((ctx) => ctx.log.info(`trace AfterGroup ${ctx.groupName}`));
BeforeFeature({ tags: 'not @fail-feature-hook' }, (ctx) => { ctx.feature.set('f', ctx.featureInfo.name); ctx.log.info(`trace BeforeFeature ${ctx.featureInfo.name}`); });
AfterFeature((ctx) => ctx.log.info(`trace AfterFeature ${ctx.featureInfo.name}`));
BeforeRule((ctx) => ctx.log.info(`trace BeforeRule ${ctx.rule?.name}`));
AfterRule((ctx) => ctx.log.info(`trace AfterRule ${ctx.rule?.name}`));
Before({ tags: '@id:make-order' }, (ctx) => ctx.log.info(`trace Before ${ctx.scenario.name}`));
After({ tags: '@id:make-order' }, (ctx) => ctx.log.info(`trace After ${ctx.scenario.name}`));
BeforeStep({ tags: '@id:make-order' }, (ctx) => ctx.log.info(`trace BeforeStep ${ctx.step?.text}`));
AfterStep({ tags: '@id:make-order' }, (ctx) => ctx.log.info(`trace AfterStep ${ctx.step?.text}`));

// Failure semantics: BeforeFeature fails -> the feature's scenarios are skipped, AfterFeature still runs.
BeforeFeature({ tags: '@fail-feature-hook', name: 'seed the database' }, () => {
  throw new Error('database seed failed');
});
