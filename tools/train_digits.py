# -*- coding: utf-8 -*-
"""
Гар бичмэл цифр таних жижиг CNN-ийг MNIST дээр сургаж, data/digit_model.js болгон гаргана.
  pip install torch numpy
  curl -o mnist.npz https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz
  python3 tools/train_digits.py mnist.npz
Бүтэц js/digit.js-тэй яг таарна. Европ маягийн "7" (дундаа зураастай), "1" (дэлбээтэй)
бичлэгийг augmentation-аар нэмсэн.
"""
import sys, os, json, base64, math
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F

torch.manual_seed(0); np.random.seed(0)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = np.load(sys.argv[1] if len(sys.argv) > 1 else 'mnist.npz')
xtr, ytr, xte, yte = d['x_train'], d['y_train'], d['x_test'], d['y_test']
xtr = xtr.astype(np.float32) / 255; xte = xte.astype(np.float32) / 255


def line(img, x0, y0, x1, y1, w=1.6):
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 3) + 1
    for t in np.linspace(0, 1, n):
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        for yy in range(int(y - w), int(y + w) + 2):
            for xx in range(int(x - w), int(x + w) + 2):
                if 0 <= xx < 28 and 0 <= yy < 28:
                    dd = math.hypot(xx - x, yy - y)
                    img[yy, xx] = max(img[yy, xx], np.clip(w + 0.5 - dd, 0, 1))


def euro_style(x, y):
    """7-д дундаа зураас, 1-д дээд дэлбээ нэмэх"""
    x = x.copy()
    for i in range(len(x)):
        if y[i] == 7 and np.random.rand() < 0.35:
            rows = np.where(x[i].max(1) > 0.5)[0]
            if len(rows) < 6: continue
            r = int(rows[0] + (rows[-1] - rows[0]) * np.random.uniform(0.45, 0.6))
            cols = np.where(x[i][r] > 0.5)[0]
            if not len(cols): continue
            c = cols.mean()
            line(x[i], c - np.random.uniform(3, 5), r + np.random.uniform(-1, 1), c + np.random.uniform(3, 5), r + np.random.uniform(-1, 1))
        elif y[i] == 1 and np.random.rand() < 0.45:
            rows = np.where(x[i].max(1) > 0.5)[0]
            if len(rows) < 6: continue
            r = rows[0]
            cols = np.where(x[i][r] > 0.3)[0]
            if not len(cols): continue
            c = cols.mean()
            line(x[i], c, r, c - np.random.uniform(3, 6), r + np.random.uniform(3, 6))
            if np.random.rand() < 0.3:
                rb = rows[-1]; cb = np.where(x[i][rb] > 0.3)[0]
                if len(cb): line(x[i], cb.mean() - 4, rb, cb.mean() + 4, rb)
    return x


class Net(nn.Module):
    def __init__(s):
        super().__init__()
        s.c1 = nn.Conv2d(1, 16, 5, padding=2); s.c2 = nn.Conv2d(16, 32, 5, padding=2)
        s.f1 = nn.Linear(32 * 7 * 7, 64); s.f2 = nn.Linear(64, 10); s.dp = nn.Dropout(0.3)
    def forward(s, x):
        x = F.max_pool2d(F.relu(s.c1(x)), 2)
        x = F.max_pool2d(F.relu(s.c2(x)), 2)
        x = s.dp(F.relu(s.f1(x.flatten(1))))
        return s.f2(x)


def augment(xb):
    B = xb.shape[0]
    ang = (torch.rand(B) - 0.5) * 2 * math.radians(14)
    sc = 1 + (torch.rand(B) - 0.5) * 0.3
    sh = (torch.rand(B) - 0.5) * 0.4
    tx, ty = (torch.rand(B) - 0.5) * 0.2, (torch.rand(B) - 0.5) * 0.2
    cos, sin = torch.cos(ang) / sc, torch.sin(ang) / sc
    th = torch.stack([torch.stack([cos, -sin + sh, tx], 1), torch.stack([sin, cos, ty], 1)], 1)
    g = F.affine_grid(th, xb.shape, align_corners=False)
    xb = F.grid_sample(xb, g, align_corners=False, padding_mode='zeros')
    r = torch.rand(B)
    dil = F.max_pool2d(xb, 3, 1, 1); ero = -F.max_pool2d(-xb, 3, 1, 1)
    m1 = (r < 0.25).view(B, 1, 1, 1).float(); m2 = ((r > 0.88)).view(B, 1, 1, 1).float()
    xb = xb * (1 - m1 - m2) + dil * m1 + torch.maximum(ero, xb * 0.6) * m2
    # бэхний өнгөний тод/бүдэг, шуугиан
    xb = xb.clamp(0, 1) ** (0.6 + torch.rand(B, 1, 1, 1) * 0.9) * (0.75 + torch.rand(B, 1, 1, 1) * 0.25)
    xb = xb + (torch.rand_like(xb) < 0.01).float() * torch.rand_like(xb) * 0.5
    return xb.clamp(0, 1)


net = Net()
opt = torch.optim.Adam(net.parameters(), 2e-3)
Xte = torch.tensor(xte)[:, None]; Yte = torch.tensor(yte).long()
EP = int(os.environ.get('EPOCHS', 10))
sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=EP * (60000 // 128 + 1))
for ep in range(EP):
    xe = torch.tensor(euro_style(xtr, ytr))[:, None]; ye = torch.tensor(ytr).long()
    perm = torch.randperm(60000); net.train()
    for i in range(0, 60000, 128):
        idx = perm[i:i + 128]
        loss = F.cross_entropy(net(augment(xe[idx])), ye[idx], label_smoothing=0.05)
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    net.eval()
    with torch.no_grad():
        acc = (net(Xte).argmax(1) == Yte).float().mean().item()
        acca = (net(augment(Xte)).argmax(1) == Yte).float().mean().item()
    print(f'epoch {ep + 1}: test {acc:.4f}  aug-test {acca:.4f}', flush=True)

# --- int8 квантчлал ба экспорт
tensors, buf, off = [], bytearray(), 0
P = {n: p.detach().numpy() for n, p in net.named_parameters()}
names = [('c1w', 'c1.weight'), ('c1b', 'c1.bias'), ('c2w', 'c2.weight'), ('c2b', 'c2.bias'),
         ('f1w', 'f1.weight'), ('f1b', 'f1.bias'), ('f2w', 'f2.weight'), ('f2b', 'f2.bias')]
Q = {}
for js, tn in names:
    a = P[tn].astype(np.float32)
    if a.ndim > 1:
        O = a.shape[0]; flat = a.reshape(O, -1)
        scale = np.abs(flat).max(1) / 127 + 1e-12
        q = np.round(flat / scale[:, None]).astype(np.int8)
        per = flat.shape[1]; Q[js] = (q * scale[:, None]).reshape(a.shape)
    else:
        scale = np.array([np.abs(a).max() / 127 + 1e-12]); q = np.round(a / scale[0]).astype(np.int8)
        per = a.size; Q[js] = q * scale[0]
    tensors.append(dict(name=js, size=int(a.size), off=off, per=int(per), scale=[float(round(s, 9)) for s in scale]))
    buf += q.tobytes(); off += a.size

# квантчилсан загварын нарийвчлал
with torch.no_grad():
    for js, tn in names:
        dict(net.named_parameters())[tn].copy_(torch.tensor(Q[js]).reshape(dict(net.named_parameters())[tn].shape))
    print('quantized test', (net(Xte).argmax(1) == Yte).float().mean().item())

out = os.path.join(ROOT, 'data', 'digit_model.js')
with open(out, 'w') as f:
    f.write('// Автоматаар үүсгэсэн: tools/train_digits.py (MNIST CNN, int8)\nwindow.DIGIT_MODEL = ')
    json.dump(dict(tensors=tensors, data=base64.b64encode(bytes(buf)).decode()), f)
    f.write(';\n')
print('saved', out, os.path.getsize(out), 'bytes')
