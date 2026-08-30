/*
* Licensed to the Apache Software Foundation (ASF) under one
* or more contributor license agreements.  See the NOTICE file
* distributed with this work for additional information
* regarding copyright ownership.  The ASF licenses this file
* to you under the Apache License, Version 2.0 (the
* "License"); you may not use this file except in compliance
* with the License.  You may obtain a copy of the License at
*
*   http://www.apache.org/licenses/LICENSE-2.0
*
* Unless required by applicable law or agreed to in writing,
* software distributed under the License is distributed on an
* "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
* KIND, either express or implied.  See the License for the
* specific language governing permissions and limitations
* under the License.
*/

import AxisProxy from '../../../../../src/component/dataZoom/AxisProxy';
import DataZoomModel, { DataZoomOption } from '../../../../../src/component/dataZoom/DataZoomModel';
import { EChartsType } from '../../../../../src/echarts';
import { createChart, getECModel } from '../../../core/utHelper';


describe('dataZoom/AxisProxy', function () {

    let chart: EChartsType;

    afterEach(function () {
        chart && chart.dispose();
    });

    function createDataZoomChart(
        yAxisType: 'log' | 'value',
        dataZoomOption: DataZoomOption
    ): AxisProxy {
        chart = createChart();
        chart.setOption({
            animation: false,
            xAxis: {},
            yAxis: {
                type: yAxisType,
                min: 1,
                max: yAxisType === 'log' ? 10000 : 10001
            },
            dataZoom: [{
                ...dataZoomOption,
                yAxisIndex: 0,
                type: 'slider'
            }],
            series: [{
                type: 'line',
                data: [[0, 1], [1, 10], [2, 100], [3, 1000], [4, 10000]]
            }]
        });

        const dataZoomModel = getECModel(chart).getComponent('dataZoom') as DataZoomModel;
        return dataZoomModel.getAxisProxy('y', 0);
    }

    it('maps percentages through logarithmic scale space', function () {
        const axisProxy = createDataZoomChart('log', {start: 0, end: 100});
        const percentages = [0, 25, 50, 75, 100];
        const expectedValues = [1, 10, 100, 1000, 10000];

        percentages.forEach(function (percent, idx) {
            const window = axisProxy.calculateDataWindow({start: 0, end: percent});
            expect(window.value[1]).toBeCloseTo(expectedValues[idx], 10);
        });
    });

    it('maps logarithmic values back to visual percentages', function () {
        const axisProxy = createDataZoomChart('log', {startValue: 10, endValue: 1000});
        const window = axisProxy.getWindow();

        expect(window.percent).toEqual([25, 75]);
        expect(window.percentInverted).toEqual([25, 75]);
    });

    it('applies percentage span constraints in logarithmic scale space', function () {
        const axisProxy = createDataZoomChart('log', {
            startValue: 1000,
            endValue: 1100,
            minSpan: 25
        });
        const window = axisProxy.getWindow();

        expect(window.percent).toEqual([75, 100]);
        expect(window.value).toEqual([1000, 10000]);
    });

    it('preserves additive value span constraints', function () {
        const axisProxy = createDataZoomChart('log', {
            start: 75,
            end: 100,
            maxValueSpan: 999
        });
        const window = axisProxy.getWindow();

        expect(window.value[0]).toBe(1000);
        expect(window.value[1]).toBeCloseTo(1999, 10);
        expect(window.percent[0]).toBe(75);
        expect(window.percent[1]).toBeLessThan(100);
    });

    it('keeps arithmetic mapping for non-logarithmic axes', function () {
        const axisProxy = createDataZoomChart('value', {start: 25, end: 75});
        const window = axisProxy.getWindow();

        expect(window.value).toEqual([2501, 7501]);
        expect(window.percentInverted).toEqual([25, 75]);
    });
});
