import React from 'react'
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import Button from "chat-list/components/button";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription
} from "chat-list/components/ui/form";
import { Input } from "chat-list/components/ui/input";
import { Textarea } from 'chat-list/components/ui/textarea'
import { Checkbox, CheckboxGroup } from '../ui/checkbox';
import useChatState from 'chat-list/hook/useChatState';
import { snakeToWords } from 'chat-list/utils';
import EmojiSelector from 'chat-list/components/emoji-select'
import { IAgent } from 'chat-list/types/agent';
// import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
// 更新表单的 schema 以匹配你的数据模型
const formSchema = z.object({
    avatar: z.string(),
    name: z.string().min(2, {
        message: "Name must be at least 2 characters.",
    }).refine(data => !/\s/.test(data), {
        message: 'Name cannot contain spaces.',
    }),
    description: z.string().min(2, {
        message: "Description must be at least 10 characters."
    }).max(100, {
        message: "Description must be at most 100 characters."
    }),
    instruction: z.string(),
    tools: z.array(z.string()).optional(),
    // agents: z.array(z.string()).optional(),
    // visibility: z.enum(["private", "public"]),
    // status: z.enum(["active", "inactive"]),
    // version: z.string(),
    dataAsContext: z.boolean().optional(),
    // tags: z.array(z.string()),
    // actions: z.array(z.string()),
    // owner: z.string()
});

interface IAgentFormProps {
    value?: IAgent,
    onSubmit?: (data: z.infer<typeof formSchema>) => void;
}

export default function AgenForm(props: IAgentFormProps) {
    const { value = {}, onSubmit } = props;
    const { tools } = useChatState();
    // 使用 react-hook-form 创建表单
    const form = useForm({
        values: value,
        resolver: zodResolver(formSchema),
    });

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3 sm:w-[500px] mx-auto">
                <FormField
                    control={form.control}
                    name="avatar"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Avatar</FormLabel>
                            <FormControl>
                                <EmojiSelector {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Name</FormLabel>
                            <FormControl>
                                <Input placeholder="Enter Name" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Description</FormLabel>
                            <FormControl>
                                <Input placeholder="Enter Description" {...field} />
                            </FormControl>
                            <FormDescription>
                                Shown in the mention list.
                            </FormDescription>
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="introduce"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>introduction</FormLabel>
                            <FormControl>
                                <Textarea rows={2} placeholder="Enter introduction" {...field} />
                            </FormControl>
                            <FormDescription>
                                Welcome message, such as I&apos;m Sally ...
                            </FormDescription>
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="instruction"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Instruction</FormLabel>
                            <FormControl>
                                <Textarea rows={4} placeholder="Enter Instruction" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="tools"
                    render={({ field }) => {
                        const { value, ...rest } = field;
                        return (
                            <FormItem>
                                <FormLabel>Tools</FormLabel>
                                <FormControl>
                                    <CheckboxGroup
                                        className='grid grid-cols-1 sm:grid-cols-3 gap-2'
                                        value={value || []} {...rest}
                                        options={tools.map((tool) => ({
                                            value: tool.name,
                                            text: snakeToWords(tool.name)
                                        }))}
                                    />
                                </FormControl>
                                <FormMessage />

                            </FormItem>
                        )
                    }}
                />

                <FormField
                    control={form.control}
                    name="dataAsContext"
                    render={({ field }) => (
                        <FormItem className='flex flex-col'>
                            <FormLabel>Data As Context</FormLabel>
                            <FormControl>
                                <Checkbox checked={field.value} placeholder="Is use data as context" onCheckedChange={field.onChange} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                {/* <FormField
                    control={form.control}
                    name="visibility"
                    render={({ field }) => (
                        <FormItem className='flex flex-col'>
                            <FormLabel>Visibility</FormLabel>
                            <FormControl>
                                <RadioGroup className="flex flex-row" {...field}>
                                    {
                                        ["private", "public"].map((value) => {
                                            return (
                                                <div key={value} className="flex items-center">
                                                    <RadioGroupItem id={`x-${value}}`} value={value} />
                                                    <label
                                                        className="mx-1 cursor-pointer text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                                        htmlFor={`x-${value}}`}>{value}</label>
                                                </div>
                                            )
                                        })
                                    }
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                /> */}


                {/* 在这里添加其他字段的表单项，以及其他可能需要的字段。 */}
                {/* 例如，description、instruction、tools 等等。 */}

                <Button type="submit">Submit</Button>
            </form>
        </Form>
    );
}
