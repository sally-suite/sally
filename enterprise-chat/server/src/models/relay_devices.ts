import { DataTypes, Model } from 'sequelize';
import sequelize from './db';

export class RelayDeviceModel extends Model {
    public id!: number;
    public userId!: number;
    public deviceId!: string;
    public deviceName!: string;
    public platform!: string;
    public appVersion?: string;
    public authorizedAt!: Date;
    public lastOnlineAt?: Date;
    public revokedAt?: Date;
}

/**
 * 受控设备表（relay 中继）：桌面端（desk-chat）以企业账号登录后，主动出站
 * WSS 连接 /relay 网关时注册。手机端/企业端 Web 的「我的电脑」列表、吊销、
 * 信任恢复（deviceId 仍在表中即无需重新授权）都基于此表。
 *
 * 注意：实时在线状态不进 DB（放 relay 网关进程内存 / 未来 Redis），本表只存
 * 授权关系与最近在线时间，避免高频心跳写库。
 */
const RelayDevice = sequelize.define<RelayDeviceModel>('relay_device',
    {
        id: {
            type: DataTypes.BIGINT,
            primaryKey: true,
            autoIncrement: true,
        },
        // 所属企业账号（users.id 为 UUID 字符串）
        userId: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        // 机器指纹（桌面端生成并持久化，同账号内唯一）
        deviceId: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        // 用户自定义名称（如「办公室 Mac」）
        deviceName: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        // darwin / win32 / linux
        platform: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        appVersion: {
            type: DataTypes.STRING,
            defaultValue: '',
        },
        authorizedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
        },
        lastOnlineAt: {
            type: DataTypes.DATE,
            defaultValue: null,
        },
        // 吊销时间，null = 授权中
        revokedAt: {
            type: DataTypes.DATE,
            defaultValue: null,
        },
    },
    {
        modelName: 'relay_devices',
        underscored: true,
        updatedAt: false,
        indexes: [
            {
                unique: true,
                fields: ['user_id', 'device_id'],
            },
        ],
    }
);

export default RelayDevice;
