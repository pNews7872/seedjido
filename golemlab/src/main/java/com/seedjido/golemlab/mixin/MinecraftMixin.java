package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.client.GolemLabClient;

import net.minecraft.client.Minecraft;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Minecraft.class)
public abstract class MinecraftMixin {
	@Inject(method = "tick", at = @At("TAIL"))
	private void golemlab$tick(CallbackInfo ci) {
		GolemLabClient.clientTick((Minecraft) (Object) this);
	}
}
