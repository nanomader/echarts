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

import { createChart, getECModel } from '../../../core/utHelper';
import { EChartsType } from '../../../../../src/echarts';
import type DataZoomModel from '../../../../../src/component/dataZoom/DataZoomModel';
import type { AxisProxyWindow } from '../../../../../src/component/dataZoom/AxisProxy';
import type { DataZoomAxisDimension } from '../../../../../src/component/dataZoom/helper';


describe('dataZoom/AxisProxy', function () {

    let chart: EChartsType;

    beforeEach(function () {
        chart = createChart();
    });

    afterEach(function () {
        chart.dispose();
    });

    function getWindow(axisDim?: DataZoomAxisDimension): AxisProxyWindow {
        const dataZoomModel = getECModel(chart).getComponent('dataZoom', 0) as unknown as DataZoomModel;
        return dataZoomModel.getAxisProxy(axisDim || 'y', 0).getWindow();
    }

    // The value window is rounded for display (see `getAcceptableTickPrecision`), so compare
    // relatively. The log and linear answers differ by orders of magnitude in these cases,
    // hence a 1% tolerance is far tighter than what distinguishes them.
    function expectCloseRel(actual: number, expected: number): void {
        expect(Math.abs(actual / expected - 1)).toBeLessThan(0.01);
    }

    // A log y axis controlled by a slider dataZoom.
    // `filterMode: 'none'` keeps the raw extent stable across re-renders, so the assertions
    // below are about the percent <-> value mapping only.
    function setLogOption(opt: {
        logBase?: number,
        min?: number,
        max?: number,
        data: number[],
        start?: number,
        end?: number
    }): void {
        chart.setOption({
            xAxis: { type: 'category', data: ['a', 'b', 'c'] },
            yAxis: {
                type: 'log',
                logBase: opt.logBase,
                min: opt.min,
                max: opt.max
            },
            dataZoom: [{
                type: 'slider',
                yAxisIndex: 0,
                filterMode: 'none',
                start: opt.start,
                end: opt.end
            }],
            series: [{
                type: 'line',
                data: opt.data
            }]
        });
    }

    describe('log axis percent -> value', function () {

        it('maps the middle of the slider to the geometric middle of the extent', function () {
            setLogOption({
                min: 1,
                max: 1000000,
                data: [1, 1000, 1000000],
                start: 50,
                end: 100
            });

            const zoomWindow = getWindow();
            // Geometric: pow(10, (0 + 6) / 2) === 1000.
            // The previous linear mapping produced ~500000 here, which sits visually far above
            // the middle of a log axis - the lower orders of magnitude were unreachable. See #20927.
            expectCloseRel(zoomWindow.value[0], 1000);
            expect(zoomWindow.value[1]).toBe(1000000);
        });

        it('maps intermediate percents through the log space', function () {
            setLogOption({
                min: 1,
                max: 1000000,
                data: [1, 1000, 1000000],
                start: 25,
                end: 75
            });

            const zoomWindow = getWindow();
            expectCloseRel(zoomWindow.value[0], Math.pow(10, 1.5));
            expectCloseRel(zoomWindow.value[1], Math.pow(10, 4.5));
        });

        it('keeps 0% and 100% exactly on the raw extent ends', function () {
            setLogOption({
                min: 1,
                max: 1000000,
                data: [1, 1000, 1000000],
                start: 0,
                end: 100
            });

            const zoomWindow = getWindow();
            expect(zoomWindow.value[0]).toBe(1);
            expect(zoomWindow.value[1]).toBe(1000000);
            expect(zoomWindow.percent).toEqual([0, 100]);
            expect(zoomWindow.percentInverted[0]).toBe(0);
            expect(zoomWindow.percentInverted[1]).toBe(100);
        });

        it('uses the configured logBase', function () {
            setLogOption({
                logBase: 2,
                min: 1,
                max: 1024,
                data: [1, 32, 1024],
                start: 50,
                end: 100
            });

            const zoomWindow = getWindow();
            // pow(2, (0 + 10) / 2) === 32.
            expectCloseRel(zoomWindow.value[0], 32);
            expect(zoomWindow.value[1]).toBe(1024);
        });
    });

    describe('log axis value -> percent', function () {

        it('inverts values through the log space and round trips', function () {
            setLogOption({
                min: 1,
                max: 1000000,
                data: [1, 1000, 1000000]
            });

            chart.dispatchAction({
                type: 'dataZoom',
                dataZoomIndex: 0,
                startValue: 100,
                endValue: 10000
            });

            const valueModeWindow = getWindow();
            expectCloseRel(valueModeWindow.value[0], 100);
            expectCloseRel(valueModeWindow.value[1], 10000);
            // log10(100) / log10(1e6) === 1 / 3; log10(1e4) / log10(1e6) === 2 / 3.
            expect(valueModeWindow.percent[0]).toBeCloseTo(100 / 3, 6);
            expect(valueModeWindow.percent[1]).toBeCloseTo(200 / 3, 6);

            // Re-applying those percents must reproduce the same value window.
            chart.dispatchAction({
                type: 'dataZoom',
                dataZoomIndex: 0,
                start: valueModeWindow.percent[0],
                end: valueModeWindow.percent[1]
            });

            const percentModeWindow = getWindow();
            expectCloseRel(percentModeWindow.value[0], 100);
            expectCloseRel(percentModeWindow.value[1], 10000);
        });
    });

    describe('non-log axes keep the linear mapping', function () {

        it('value axis', function () {
            chart.setOption({
                xAxis: { type: 'category', data: ['a', 'b', 'c'] },
                yAxis: { type: 'value', min: 0, max: 1000 },
                dataZoom: [{
                    type: 'slider',
                    yAxisIndex: 0,
                    filterMode: 'none',
                    start: 20,
                    end: 60
                }],
                series: [{ type: 'line', data: [1, 500, 1000] }]
            });

            const zoomWindow = getWindow();
            expect(zoomWindow.value[0]).toBe(200);
            expect(zoomWindow.value[1]).toBe(600);
            expect(zoomWindow.percentInverted[0]).toBeCloseTo(20, 6);
            expect(zoomWindow.percentInverted[1]).toBeCloseTo(60, 6);
        });

        it('value axis with a wide positive extent stays linear', function () {
            chart.setOption({
                xAxis: { type: 'category', data: ['a', 'b', 'c'] },
                yAxis: { type: 'value', min: 1, max: 1000000 },
                dataZoom: [{
                    type: 'slider',
                    yAxisIndex: 0,
                    filterMode: 'none',
                    start: 50,
                    end: 100
                }],
                series: [{ type: 'line', data: [1, 1000, 1000000] }]
            });

            const zoomWindow = getWindow();
            // Linear midpoint, not the geometric 1000.
            expectCloseRel(zoomWindow.value[0], 500000.5);
            expect(zoomWindow.value[1]).toBe(1000000);
        });

        it('category axis', function () {
            chart.setOption({
                xAxis: { type: 'category', data: ['a', 'b', 'c', 'd', 'e'] },
                yAxis: { type: 'value' },
                dataZoom: [{
                    type: 'slider',
                    xAxisIndex: 0,
                    filterMode: 'none',
                    start: 0,
                    end: 50
                }],
                series: [{ type: 'line', data: [1, 2, 3, 4, 5] }]
            });

            const zoomWindow = getWindow('x');
            expect(zoomWindow.value[0]).toBe(0);
            expect(zoomWindow.value[1]).toBe(2);
        });
    });

    describe('degenerate log extents', function () {

        function expectNoInfinity(zoomWindow: AxisProxyWindow): void {
            // `getWindow().value` is documented to have only NaN or finite numbers.
            expect(isFinite(zoomWindow.value[0]) || isNaN(zoomWindow.value[0])).toBe(true);
            expect(isFinite(zoomWindow.value[1]) || isNaN(zoomWindow.value[1])).toBe(true);
            expect(isFinite(zoomWindow.percent[0])).toBe(true);
            expect(isFinite(zoomWindow.percent[1])).toBe(true);
        }

        it('blank log axis (no data) falls back without leaking Infinity', function () {
            setLogOption({
                data: [],
                start: 30,
                end: 70
            });

            const zoomWindow = getWindow();
            expectNoInfinity(zoomWindow);
            expect(zoomWindow.percent).toEqual([30, 70]);
        });

        it('single data value log axis produces a finite window', function () {
            setLogOption({
                data: [5],
                start: 30,
                end: 70
            });

            const zoomWindow = getWindow();
            expectNoInfinity(zoomWindow);
            expect(isFinite(zoomWindow.value[0])).toBe(true);
            expect(isFinite(zoomWindow.value[1])).toBe(true);
        });

        it('non-positive configured min on a log axis produces a finite window', function () {
            setLogOption({
                min: 0,
                max: 1000,
                data: [1, 10, 1000],
                start: 30,
                end: 70
            });

            const zoomWindow = getWindow();
            expectNoInfinity(zoomWindow);
            expect(isFinite(zoomWindow.value[0])).toBe(true);
            expect(isFinite(zoomWindow.value[1])).toBe(true);
        });
    });
});
