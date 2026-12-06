import {
  collectConnectedProcessInstanceInternalIds,
  filterConnectedUncalculatedMultiplicationFactorIssues,
  getLifeCycleModelSdkIssueTabName,
  lifeCycleModelSdkValidationTestUtils,
  normalizeLifeCycleModelProcessInstanceSdkValidationDetails,
  normalizeLifeCycleModelSdkValidationDetails,
} from '@/pages/LifeCycleModels/sdkValidation';
import { LOCALE_CAPABILITY_MATRIX } from '@/services/general/localeCapabilities';

describe('LifeCycleModels sdkValidation', () => {
  it('keeps ordinary metadata and unknown paths separate from reviewer tabs', () => {
    expect(getLifeCycleModelSdkIssueTabName()).toBeUndefined();
    expect(getLifeCycleModelSdkIssueTabName([0])).toBeUndefined();
    expect(
      getLifeCycleModelSdkIssueTabName(['lifeCycleModelDataSet', 'administrativeInformation']),
    ).toBe('administrativeInformation');
    expect(getLifeCycleModelSdkIssueTabName(['modellingAndValidation'])).toBe(
      'modellingAndValidation',
    );
    expect(getLifeCycleModelSdkIssueTabName(['other', 'complianceDeclarations'])).toBe('other');
  });
  it.each([
    ['validation', [], 'validation'],
    ['validation', ['review', 0, '@type'], 'validation'],
    ['complianceDeclarations', [], 'complianceDeclarations'],
    ['complianceDeclarations', [0, 'compliance', 0], 'complianceDeclarations'],
    ['dataSourcesTreatmentEtc', ['useAdviceForDataSet'], 'modellingAndValidation'],
  ])('maps %s SDK errors to their actual form tab', (section, suffix, tabName) => {
    const details = normalizeLifeCycleModelSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: ['lifeCycleModelDataSet', 'modellingAndValidation', section, ...suffix],
        },
      ],
      { lifeCycleModelDataSet: {} },
    );
    expect(details).toHaveLength(1);
    expect(details[0].tabName).toBe(tabName);
  });

  const {
    getProcessInstanceDisplayLabel,
    toLocaleLang,
    toProcessInstanceFieldDetail,
    toProcessInstanceList,
  } = lifeCycleModelSdkValidationTestUtils;

  it('covers locale and process-instance helper fallbacks', () => {
    expect(toLocaleLang()).toBe('en');
    LOCALE_CAPABILITY_MATRIX.forEach(({ appLocale, contentLanguage }) => {
      if (!contentLanguage) {
        throw new Error(`Missing content capability for ${appLocale}.`);
      }
      expect(toLocaleLang(appLocale)).toBe(contentLanguage);
    });
    expect(toProcessInstanceList(null)).toEqual([]);
    expect(toProcessInstanceList({ '@dataSetInternalID': 'node-1' })).toEqual([
      { '@dataSetInternalID': 'node-1' },
    ]);

    expect(
      getProcessInstanceDisplayLabel(
        {
          '@dataSetInternalID': 'node-2',
          referenceToProcess: {
            'common:shortDescription': [],
            '@refObjectId': 'process-ref-2',
          },
        },
        'en-US',
      ),
    ).toBe('process-ref-2');
    expect(
      getProcessInstanceDisplayLabel(
        {
          '@dataSetInternalID': 'node-3',
          referenceToProcess: {
            'common:shortDescription': [],
            '@refObjectId': undefined,
          },
        },
        'en-US',
      ),
    ).toBe('node-3');
    expect(
      toProcessInstanceFieldDetail(
        {
          fieldPath: 'lifeCycleModelInformation.technology.processes.processInstance.0',
          formName: ['lifeCycleModelInformation', 'technology', 'processes', 'processInstance', 0],
          key: 'detail-key',
        } as any,
        {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              technology: {
                processes: {
                  processInstance: [{}],
                },
              },
            },
          },
        },
        'en-US',
      ),
    ).toBeNull();
    expect(
      toProcessInstanceFieldDetail(
        {
          fieldPath:
            'lifeCycleModelInformation.technology.processes.processInstance.0.referenceToProcess.@refObjectId',
          formName: ['lifeCycleModelInformation', 'technology', 'processes', 'processInstance', 0],
          key: 'detail-key',
          rawCode: 'raw_process_instance_code',
        } as any,
        {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              technology: {
                processes: {
                  processInstance: [
                    {
                      '@dataSetInternalID': 'node-10',
                      referenceToProcess: {
                        '@refObjectId': 'process-ref-10',
                      },
                    },
                  ],
                },
              },
            },
          },
        },
        'en-US',
      ),
    ).toMatchObject({
      fieldPath: 'processInstance[#node-10].referenceToProcess.@refObjectId',
      formName: [],
      key: expect.stringContaining('raw_process_instance_code'),
    });
    expect(
      toProcessInstanceFieldDetail(
        {
          fieldPath: 'lifeCycleModelInformation.technology.processes.processInstance.0',
          formName: ['lifeCycleModelInformation', 'technology', 'processes', 'processInstance', 0],
          key: 'detail-key',
          rawCode: 'raw_process_instance_code',
        } as any,
        {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              technology: {
                processes: {
                  processInstance: [
                    {
                      '@dataSetInternalID': 'node-11',
                    },
                  ],
                },
              },
            },
          },
        },
        'en-US',
      ),
    ).toMatchObject({
      fieldPath: 'processInstance[#node-11]',
      formName: [],
    });
  });

  it('keeps only metadata issues for the form-level validation list', () => {
    const details = normalizeLifeCycleModelSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'dataSetInformation',
            'common:name',
          ],
        },
        {
          code: 'required_missing',
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'technology',
            'processes',
            'processInstance',
            0,
            'referenceToProcess',
            '@refObjectId',
          ],
        },
      ],
      {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            dataSetInformation: {
              'common:name': undefined,
            },
            technology: {
              processes: {
                processInstance: [
                  {
                    '@dataSetInternalID': 'node-1',
                  },
                ],
              },
            },
          },
        },
      },
    );

    expect(details).toEqual([
      expect.objectContaining({
        fieldPath: 'lifeCycleModelInformation.dataSetInformation.common:name',
        formName: ['lifeCycleModelInformation', 'dataSetInformation', 'common:name'],
        tabName: 'lifeCycleModelInformation',
      }),
    ]);
  });

  it('accepts metadata issue paths that are already relative to the dataset root', () => {
    const details = normalizeLifeCycleModelSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: ['modellingAndValidation', 'common:dataSetVersion'],
        },
      ],
      {
        lifeCycleModelDataSet: {
          modellingAndValidation: {
            'common:dataSetVersion': undefined,
          },
        },
      },
    );

    expect(details).toEqual([
      expect.objectContaining({
        fieldPath: 'modellingAndValidation.common:dataSetVersion',
        formName: ['modellingAndValidation', 'common:dataSetVersion'],
        tabName: 'modellingAndValidation',
      }),
    ]);
  });

  it('maps classification existence issues to the classification showValue field', () => {
    const details = normalizeLifeCycleModelSdkValidationDetails(
      [
        {
          code: 'custom',
          message: 'Classification does not exist',
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'dataSetInformation',
            'classificationInformation',
            'common:classification',
            'common:class',
            0,
            '@classId',
          ],
        },
      ],
      {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            dataSetInformation: {
              classificationInformation: {
                'common:classification': {
                  'common:class': [
                    {
                      '@classId': 'missing-classification',
                      '@level': '0',
                      '#text': 'Missing classification',
                    },
                  ],
                },
              },
            },
          },
        },
      },
    );

    expect(details).toEqual([
      expect.objectContaining({
        fieldLabel: 'Classification',
        fieldPath:
          'lifeCycleModelInformation.dataSetInformation.classificationInformation.common:classification.common:class.showValue',
        formName: [
          'lifeCycleModelInformation',
          'dataSetInformation',
          'classificationInformation',
          'common:classification',
          'common:class',
          'showValue',
        ],
        tabName: 'lifeCycleModelInformation',
        validationCode: 'custom',
      }),
    ]);
  });

  it('ignores non-metadata roots when building the form-level validation list', () => {
    expect(
      normalizeLifeCycleModelSdkValidationDetails(
        [
          {
            code: 'required_missing',
            path: ['otherTab', 'common:dataSetVersion'],
          },
        ],
        {
          lifeCycleModelDataSet: {
            otherTab: {
              'common:dataSetVersion': undefined,
            },
          },
        },
      ),
    ).toEqual([]);
  });

  it('maps process-instance issues to graph-node dataset internal ids', () => {
    const details = normalizeLifeCycleModelProcessInstanceSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'technology',
            'processes',
            'processInstance',
            0,
            'referenceToProcess',
            '@refObjectId',
          ],
        },
      ],
      {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            technology: {
              processes: {
                processInstance: [
                  {
                    '@dataSetInternalID': 'node-1',
                    referenceToProcess: {
                      'common:shortDescription': [
                        {
                          '@xml:lang': 'zh',
                          '#text': '过程一',
                        },
                        {
                          '@xml:lang': 'en',
                          '#text': 'Process One',
                        },
                      ],
                      '@refObjectId': undefined,
                    },
                  },
                ],
              },
            },
          },
        },
      },
      'zh-CN',
    );

    expect(details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldPath: 'processInstance[#node-1].referenceToProcess.@refObjectId',
          formName: ['referenceToProcess', '@refObjectId'],
          presentation: 'highlight-only',
          processInstanceInternalId: 'node-1',
          processInstanceLabel: '过程一',
          tabName: 'lifeCycleModelInformation',
        }),
      ]),
    );
  });

  it('falls back to unknown tab and validation codes when process-instance detail metadata is blank', () => {
    expect(
      toProcessInstanceFieldDetail(
        {
          fieldPath:
            'lifeCycleModelInformation.technology.processes.processInstance.0.referenceToProcess.@refObjectId',
          formName: [
            'lifeCycleModelInformation',
            'technology',
            'processes',
            'processInstance',
            0,
            'referenceToProcess',
            '@refObjectId',
          ],
          key: 'detail-key',
          rawCode: '   ',
          tabName: '   ',
          validationCode: '   ',
        } as any,
        {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              technology: {
                processes: {
                  processInstance: [
                    {
                      '@dataSetInternalID': 'node-10',
                      referenceToProcess: {
                        '@refObjectId': 'process-ref-10',
                      },
                    },
                  ],
                },
              },
            },
          },
        },
        'en-US',
      ),
    ).toMatchObject({
      fieldPath: 'processInstance[#node-10].referenceToProcess.@refObjectId',
      formName: ['referenceToProcess', '@refObjectId'],
      key: expect.stringContaining(
        'unknown:node-10:processInstance[#node-10].referenceToProcess.@refObjectId:unknown',
      ),
    });
  });

  it('keeps non-indexed process-instance issues as generic fallbacks', () => {
    const details = normalizeLifeCycleModelProcessInstanceSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: ['lifeCycleModelDataSet', 'processInstance'],
        },
      ],
      {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            technology: {
              processes: {
                processInstance: [],
              },
            },
          },
        },
      },
    );

    expect(details).toEqual([]);
  });

  it('falls back from localized labels to reference ids and node ids for process instances', () => {
    const refIdDetails = normalizeLifeCycleModelProcessInstanceSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'technology',
            'processes',
            'processInstance',
            0,
            'referenceToProcess',
            '@refObjectId',
          ],
        },
      ],
      {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            technology: {
              processes: {
                processInstance: [
                  {
                    '@dataSetInternalID': 'node-2',
                    referenceToProcess: {
                      'common:shortDescription': [
                        {
                          '@xml:lang': 'en',
                          '#text': '-',
                        },
                      ],
                      '@refObjectId': 'process-ref-2',
                    },
                  },
                ],
              },
            },
          },
        },
      },
      'en-US',
    );

    const nodeIdDetails = normalizeLifeCycleModelProcessInstanceSdkValidationDetails(
      [
        {
          code: 'required_missing',
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'technology',
            'processes',
            'processInstance',
            0,
            'referenceToProcess',
            '@refObjectId',
          ],
        },
      ],
      {
        lifeCycleModelDataSet: {
          lifeCycleModelInformation: {
            technology: {
              processes: {
                processInstance: [
                  {
                    '@dataSetInternalID': 'node-3',
                    referenceToProcess: {
                      'common:shortDescription': [],
                      '@refObjectId': undefined,
                    },
                  },
                ],
              },
            },
          },
        },
      },
    );

    expect(refIdDetails).toEqual([
      expect.objectContaining({
        processInstanceInternalId: 'node-2',
        processInstanceLabel: 'process-ref-2',
      }),
    ]);
    expect(nodeIdDetails).toEqual([
      expect.objectContaining({
        processInstanceInternalId: 'node-3',
        processInstanceLabel: 'node-3',
      }),
    ]);
  });

  it('collects connected process instance internal ids from reference nodes across undirected valid edges', () => {
    expect(collectConnectedProcessInstanceInternalIds()).toEqual(new Set());

    expect(
      collectConnectedProcessInstanceInternalIds([
        { id: '  ', data: { quantitativeReference: '1', index: '0' } } as any,
        { id: 'n-nonref', data: { quantitativeReference: '0', index: '1' } } as any,
      ]),
    ).toEqual(new Set());

    const connected = collectConnectedProcessInstanceInternalIds(
      [
        { id: 'ref-a', data: { quantitativeReference: '1', index: '0' } } as any,
        { id: 'proc-b', data: { quantitativeReference: '0', index: '1' } } as any,
        { id: 'proc-c', data: { quantitativeReference: '0', index: 2 } } as any,
        { id: 'proc-no-idx', data: { quantitativeReference: '0', index: null } } as any,
        { id: 'isolated-d', data: { quantitativeReference: '0', index: '4' } } as any,
      ],
      [
        { source: { cell: '' }, target: { cell: 'proc-b' } } as any,
        { source: { cell: 'ref-a' }, target: { cell: '' } } as any,
        { source: { cell: 'ref-a' }, target: { cell: 'ref-a' } } as any,
        { source: { cell: 'missing' }, target: { cell: 'proc-b' } } as any,
        { source: { cell: 'ref-a' }, target: { cell: 'missing' } } as any,
        { source: { cell: 'ref-a' }, target: { cell: 'proc-b' } } as any,
        { source: { cell: 'proc-c' }, target: { cell: 'ref-a' } } as any,
        { source: { cell: 'proc-b' }, target: { cell: 'proc-c' } } as any,
        { source: { cell: 'proc-b' }, target: { cell: 'proc-no-idx' } } as any,
      ],
    );

    expect(connected).toEqual(new Set(['0', '1', '2']));
  });

  it('filters missing @multiplicationFactor issues only for connected nodes with uncalculated factors', () => {
    const baseIssues = [
      undefined,
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'dataSetInformation',
          'name',
          'baseName',
        ],
      },
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          0,
          '@multiplicationFactor',
        ],
      },
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          1,
          '@multiplicationFactor',
        ],
      },
      {
        code: 'invalid_type',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          2,
          '@multiplicationFactor',
        ],
      },
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          3,
          '@multiplicationFactor',
        ],
      },
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          4,
          '@multiplicationFactor',
        ],
      },
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          'referenceToProcess',
        ],
      },
    ];

    expect(filterConnectedUncalculatedMultiplicationFactorIssues(baseIssues as any, {})).toBe(
      baseIssues,
    );

    const orderedJson = {
      lifeCycleModelDataSet: {
        lifeCycleModelInformation: {
          technology: {
            processes: {
              processInstance: [
                { '@dataSetInternalID': '0', '@multiplicationFactor': undefined },
                { '@dataSetInternalID': '1', '@multiplicationFactor': '   ' },
                { '@dataSetInternalID': '2', '@multiplicationFactor': 'not-a-number' },
                { '@dataSetInternalID': '9', '@multiplicationFactor': null },
                { '@dataSetInternalID': null, '@multiplicationFactor': undefined },
              ],
            },
          },
        },
      },
    };
    const graph = {
      nodes: [
        { id: 'n0', data: { quantitativeReference: '1', index: '0' } } as any,
        { id: 'n1', data: { quantitativeReference: '0', index: '1' } } as any,
        { id: 'n2', data: { quantitativeReference: '0', index: '2' } } as any,
      ],
      edges: [
        { source: { cell: 'n0' }, target: { cell: 'n1' } } as any,
        { source: { cell: 'n0' }, target: { cell: 'n2' } } as any,
      ],
    };

    const remaining = filterConnectedUncalculatedMultiplicationFactorIssues(
      baseIssues as any,
      orderedJson,
      graph,
    );
    expect(remaining.map((issue) => (issue as any)?.path)).toEqual([
      undefined,
      [
        'lifeCycleModelDataSet',
        'lifeCycleModelInformation',
        'dataSetInformation',
        'name',
        'baseName',
      ],
      [
        'lifeCycleModelDataSet',
        'lifeCycleModelInformation',
        'technology',
        'processes',
        'processInstance',
        2,
        '@multiplicationFactor',
      ],
      [
        'lifeCycleModelDataSet',
        'lifeCycleModelInformation',
        'technology',
        'processes',
        'processInstance',
        3,
        '@multiplicationFactor',
      ],
      [
        'lifeCycleModelDataSet',
        'lifeCycleModelInformation',
        'technology',
        'processes',
        'processInstance',
        4,
        '@multiplicationFactor',
      ],
      [
        'lifeCycleModelDataSet',
        'lifeCycleModelInformation',
        'technology',
        'processes',
        'processInstance',
        'referenceToProcess',
      ],
    ]);

    const singletonJson = {
      lifeCycleModelDataSet: {
        lifeCycleModelInformation: {
          technology: {
            processes: {
              processInstance: { '@dataSetInternalID': '0' },
            },
          },
        },
      },
    };
    const singletonIssues = [
      {
        code: 'required_missing',
        path: [
          'lifeCycleModelDataSet',
          'lifeCycleModelInformation',
          'technology',
          'processes',
          'processInstance',
          '@multiplicationFactor',
        ],
      },
    ];
    expect(
      filterConnectedUncalculatedMultiplicationFactorIssues(singletonIssues, singletonJson, {
        nodes: [{ id: 'n0', data: { quantitativeReference: '1', index: '0' } } as any],
        edges: [],
      }),
    ).toEqual([]);
  });
});
