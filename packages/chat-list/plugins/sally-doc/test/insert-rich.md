
### 关键算法对比

| 算法类型 | 典型模型 | 主要应用 | 计算成本 |
|---------|---------|---------|---------|
| 传统机器学习 | SVM、决策树 | 分类、回归 | 低 |
| 深度学习 | CNN、RNN | 图像、语音 | 高 |
| 大语言模型 | GPT、LLaMA | 对话、写作 | 极高 |

#
以下是用 Python 实现的简单线性回归：

```python
import numpy as np

def linear_regression(X, y, lr=0.01, epochs=1000):
    w = np.zeros(X.shape[1])
    b = 0.0
    for _ in range(epochs):
        pred = X @ w + b
        grad_w = 2 * X.T @ (pred - y) / len(y)
        grad_b = 2 * (pred - y).mean()
        w -= lr * grad_w
        b -= lr * grad_b
    return w, b
```
