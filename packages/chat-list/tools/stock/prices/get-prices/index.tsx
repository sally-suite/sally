
import description from './description.md'
import { ChatState, ITool } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import api from '@api/index'
export const func = async ({ indicator, stock_ticker, message, timespan, language, window, context }: { indicator: string, stock_ticker: string, message: IChatMessage, timespan: string, window: number, language: string, context: ChatState }) => {
    // 5,10,
    const result = api.stockIndicators({
        indicator,
        stockTicker: stock_ticker,
        timespan: timespan || 'day',
        window: window || 100,
    })

}
//indicator: 'sma' | 'ema' | 'macd' | 'rsi', stockTicker: string, timespan: 'day' | 'week' | 'month' | 'quarter' | 'year', window: number
export default {
    type: 'function',
    name: 'analyze_indicators',
    description,
    parameters: {
        "type": "object",
        "properties": {
            "indicator": {
                "type": "string",
                "description": `indicator of stock, including sma,ema,macd,rsi',    `
            },
            "stock_ticker": {
                "type": "string",
                "description": `stock ticker`
            },
            "timespan": {
                "type": "number",
                "description": `Time span of the indicator, including day,week,month,quarter,year`
            },
            "window": {
                "type": "number",
                "description": `Length of the indicator's period window,default value is 10`
            }
        },
        "required": [
            "indicator",
            "stock_ticker",
            "timespan"
        ]
    },
    func
} as unknown as ITool;

