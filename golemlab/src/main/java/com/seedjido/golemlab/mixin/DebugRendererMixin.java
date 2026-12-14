package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.client.GolemLabClient;

import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.debug.DebugRenderer;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(DebugRenderer.class)
public abstract class DebugRendererMixin {
	@Inject(method = "emitGizmos", at = @At("HEAD"))
	private void golemlab$gizmos(Frustum frustum, double camX, double camY, double camZ, float partialTick, CallbackInfo ci) {
		GolemLabClient.emitGizmos(camX, camY, camZ);
	}
}
